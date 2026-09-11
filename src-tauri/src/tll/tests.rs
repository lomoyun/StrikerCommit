use std::{fs, path::PathBuf};
use serde_json::json;
use crate::{models::{CreateManualReviewSessionInput, FileChange, FileChangeStatus, RepositoryStatus}, storage::{session_store::start_manual_review_session, task_store::unique_id}};
use super::{links, models::{LinkInput, LinkKind, Operation, Request}, runtime};

struct Fixture { root: PathBuf, db: PathBuf }
impl Fixture {
    fn new() -> Self {
        let root = std::env::temp_dir().join(unique_id("striker-tll-test"));
        fs::create_dir_all(&root).unwrap();
        Self { db: root.join("test.sqlite"), root }
    }
    fn path(&self) -> String { self.root.to_string_lossy().into_owned() }
}
impl Drop for Fixture { fn drop(&mut self) { let _ = fs::remove_dir_all(&self.root); } }

#[tokio::test]
async fn bundled_runtime_round_trips_unicode_and_closes_stdin() {
    let fixture = Fixture::new();
    let directory = fs::canonicalize(PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/tll")).unwrap();
    let request = |operation, input, read_only| Request { repository_path: fixture.path(), operation, input, read_only };
    let empty = runtime::call(&directory, request(Operation::Project, json!({}), true)).await.unwrap();
    assert_eq!(false, empty["initialized"]);
    assert!(!fixture.root.join(".tll").exists());
    let options = json!({"actor":"张三", "platforms":[], "hooks":false});
    let preview = runtime::call(&directory, request(Operation::InstallPreview, options.clone(), true)).await.unwrap();
    let mut apply = options;
    apply["previewToken"] = preview["previewToken"].clone(); apply["confirmed"] = json!(true);
    runtime::call(&directory, request(Operation::InstallApply, apply, false)).await.unwrap();
    let task = runtime::call(&directory, request(Operation::Create, json!({"title":"桌面任务", "id":"desktop"}), false)).await.unwrap();
    assert_eq!("桌面任务", task["meta"]["title"]);
    let error = runtime::call(&directory, request(Operation::Update, json!({"id":"desktop","expectedRevision":"stale","prd":"overwrite"}), false)).await.unwrap_err();
    assert_eq!("REVISION_CONFLICT", error.code);
    let read_only = runtime::call(&directory, request(Operation::Create, json!({"title":"blocked"}), true)).await.unwrap_err();
    assert_eq!("READ_ONLY", read_only.code);
}

#[test]
fn evidence_links_are_scoped_idempotent_and_do_not_delete_sources() {
    let fixture = Fixture::new();
    let status = RepositoryStatus { path: fixture.path(), branch: "test".into(), head: "abc".into(), is_dirty: true, scan_started_at: "0".into(), scan_duration_ms: 0,
        changes: vec![FileChange { path: "a.ts".into(), status: FileChangeStatus::Modified, is_binary: false, additions: 1, deletions: 0 }], warnings: vec![] };
    let review = start_manual_review_session(&fixture.db, CreateManualReviewSessionInput { repository_path: fixture.path(), title: "Evidence".into(), prompt: None }, status).unwrap();
    let input = || LinkInput { repository_path: fixture.path(), task_id: "delivery".into(), task_revision: "a".repeat(64), kind: LinkKind::ReviewSession,
        target_id: review.detail.id.clone(), turn_id: Some(review.detail.turns[0].id.clone()), file_path: Some("a.ts".into()), reason: "Explicit scoped assignment".into() };
    let first = links::save(&fixture.db, input()).unwrap(); let repeated = links::save(&fixture.db, input()).unwrap();
    assert_eq!(first[0].id, repeated[0].id); assert_eq!(repeated.len(), 1);
    let mut different_task = input(); different_task.task_id = "another".into(); links::save(&fixture.db, different_task).unwrap();
    let mut invalid = input(); invalid.turn_id = Some("other-turn".into()); assert!(links::save(&fixture.db, invalid).is_err());
    let mut invalid = input(); invalid.file_path = Some("../outside".into()); assert!(links::save(&fixture.db, invalid).is_err());
    let mut invalid = input(); invalid.repository_path = fixture.root.join("other").to_string_lossy().into_owned(); assert!(links::save(&fixture.db, invalid).is_err());
    links::remove(&fixture.db, &fixture.path(), &first[0].id).unwrap();
    assert!(links::list(&fixture.db, &fixture.path(), "delivery").unwrap().is_empty());
    assert_eq!(links::list(&fixture.db, &fixture.path(), "another").unwrap().len(), 1);
    assert!(crate::storage::session_store::get_review_session(&fixture.db, review.detail.id).is_ok());
}

#[test]
fn ipc_operation_whitelist_rejects_git_and_unknown_commands() {
    assert!(serde_json::from_value::<Request>(json!({"repositoryPath":".","operation":"autoCommit"})).is_err());
    assert!(serde_json::from_value::<Request>(json!({"repositoryPath":".","operation":"shell"})).is_err());
    assert!(runtime::runtime_directory(&PathBuf::from("missing")).unwrap().ends_with("resources/tll"));
}
