use rusqlite::Connection;

use crate::models::{
    CreateManualReviewSessionInput, FileChange, FileChangeStatus, RepositoryStatus,
};
use crate::storage::migrations::initialize_database;
use crate::storage::session_store::{
    get_review_session, list_review_sessions, refresh_review_session, start_manual_review_session,
};
use crate::storage::task_store::unique_id;

fn test_database_path(name: &str) -> std::path::PathBuf {
    std::env::temp_dir().join(format!("striker-commit-session-{name}-{}.sqlite", unique_id("test")))
}

#[test]
fn session_migrations_are_idempotent() {
    let path = test_database_path("migration");

    initialize_database(&path).expect("fresh migration should work");
    initialize_database(&path).expect("second migration should work");

    let connection = Connection::open(&path).expect("test database should open");
    let version_count: u32 = connection
        .query_row("SELECT COUNT(*) FROM schema_migrations", [], |row| row.get(0))
        .expect("schema_migrations should exist");

    assert_eq!(2, version_count);
}

#[test]
fn manual_review_session_round_trip() {
    let path = test_database_path("round-trip");
    let initial_status = repository_status(vec![change("src/app/App.tsx", FileChangeStatus::Modified, 8, 2)]);

    let created = start_manual_review_session(
        &path,
        CreateManualReviewSessionInput {
            repository_path: initial_status.path.clone(),
            title: "Manual review".to_string(),
            prompt: Some("Review external agent work".to_string()),
        },
        initial_status,
    )
    .expect("session should be created");

    assert_eq!("Manual review", created.detail.title);
    assert_eq!(1, created.detail.review_files.len());

    let summaries = list_review_sessions(&path, None).expect("sessions should list");
    assert_eq!(1, summaries.len());
    assert_eq!("Manual review", summaries[0].title);

    let refreshed_status = repository_status(vec![
        change("src/app/App.tsx", FileChangeStatus::Modified, 10, 2),
        change("src-tauri/src/lib.rs", FileChangeStatus::Modified, 3, 1),
    ]);
    let refreshed = refresh_review_session(&path, created.detail.id.clone(), refreshed_status)
        .expect("session should refresh");

    assert_eq!(2, refreshed.detail.current_snapshot.changed_files.len());
    assert_eq!(2, refreshed.detail.review_files.len());

    let detail = get_review_session(&path, created.detail.id).expect("session should load");
    assert_eq!("manual", detail.detail.agent_source);
    assert_eq!(2, detail.detail.current_snapshot.changed_files.len());
}

fn repository_status(changes: Vec<FileChange>) -> RepositoryStatus {
    RepositoryStatus {
        path: "E:\\projects\\StrikerCommit".to_string(),
        branch: "main".to_string(),
        head: "abc1234".to_string(),
        is_dirty: !changes.is_empty(),
        scan_started_at: "1765321200".to_string(),
        scan_duration_ms: 4,
        changes,
        warnings: Vec::new(),
    }
}

fn change(path: &str, status: FileChangeStatus, additions: u32, deletions: u32) -> FileChange {
    FileChange {
        path: path.to_string(),
        status,
        is_binary: false,
        additions,
        deletions,
    }
}
