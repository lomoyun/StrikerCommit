use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::chat::adw_tools::{
    AdwToolRegistry, ToolScope, BUILD_CONTEXT_PACK, GET_FILE_DIFF, GET_REPOSITORY_STATUS,
    GET_REVIEW_SESSION, GET_TURN_DETAIL,
};
use crate::chat::loop_service::{run_agent_loop, AgentLoopInput, AgentLoopRuntime, LoopStopReason};
use crate::chat::loop_test_support::{text_step, tool_step, ScriptedModel};
use crate::chat::tools::{ToolCall, ToolExecutionStatus, ToolRegistry};
use crate::models::CreateManualReviewSessionInput;
use crate::repository::status::get_repository_status;
use crate::storage::session_store;

struct TestRepo {
    path: PathBuf,
}

impl TestRepo {
    fn new(name: &str) -> Self {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock")
            .as_nanos();
        let path = std::env::temp_dir().join(format!("adw-tool-{name}-{nonce}"));
        fs::create_dir_all(&path).expect("create repo dir");
        run_git(&path, &["init"]);
        run_git(&path, &["config", "user.email", "test@example.com"]);
        run_git(&path, &["config", "user.name", "ADW Test"]);
        Self { path }
    }

    fn commit_file(&self, relative: &str, content: &str) {
        let path = self.path.join(relative);
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).expect("create parent");
        }
        fs::write(path, content).expect("write file");
        run_git(&self.path, &["add", relative]);
        run_git(&self.path, &["commit", "-m", "fixture"]);
    }
}

impl Drop for TestRepo {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

#[test]
fn registry_exposes_only_tools_allowed_by_scope() {
    let repo = TestRepo::new("definitions");
    let database = repo.path.join("adw.db");
    let no_repo =
        AdwToolRegistry::new(ToolScope::new(None, database.clone(), None, None).expect("scope"));
    assert!(no_repo.list_definitions().is_empty());

    let repository_only = AdwToolRegistry::new(
        ToolScope::new(Some(repo.path.clone()), database.clone(), None, None).expect("scope"),
    );
    assert_eq!(repository_only.list_definitions().len(), 3);

    let session = create_session(&repo, &database);
    let turn_id = session.detail.turns[0].id.clone();
    let full_scope = AdwToolRegistry::new(
        ToolScope::new(
            Some(repo.path.clone()),
            database,
            Some(session.detail.id),
            Some(turn_id),
        )
        .expect("scope"),
    );
    assert_eq!(full_scope.list_definitions().len(), 5);
}

#[test]
fn repository_status_and_file_diff_return_bounded_structured_results() {
    let repo = TestRepo::new("repository");
    repo.commit_file("src/lib.rs", "fn before() {}\n");
    fs::write(repo.path.join("src/lib.rs"), "fn after() {}\n").expect("modify file");
    let registry = repository_registry(&repo);

    let status = registry.execute(&call(GET_REPOSITORY_STATUS, "{}"));
    assert_eq!(status.status, ToolExecutionStatus::Success);
    assert!(status
        .structured_json
        .as_deref()
        .unwrap_or_default()
        .contains("src/lib.rs"));

    let diff = registry.execute(&call(GET_FILE_DIFF, r#"{"filePath":"src/lib.rs"}"#));
    assert_eq!(diff.status, ToolExecutionStatus::Success);
    assert!(diff.content.contains("fn after"));
    assert!(diff.content.chars().count() <= 8_000);
}

#[test]
fn file_diff_rejects_paths_outside_repository() {
    let repo = TestRepo::new("traversal");
    let registry = repository_registry(&repo);

    let result = registry.execute(&call(GET_FILE_DIFF, r#"{"filePath":"../outside.txt"}"#));

    assert_eq!(result.status, ToolExecutionStatus::Error);
    assert!(result.content.contains("outside the selected repository"));
}

#[test]
fn review_session_and_turn_are_bound_to_selected_repository() {
    let repo = TestRepo::new("session");
    repo.commit_file("README.md", "fixture\n");
    let database = repo.path.join("adw.db");
    let session = create_session(&repo, &database);
    let turn_id = session.detail.turns[0].id.clone();
    let registry = AdwToolRegistry::new(
        ToolScope::new(
            Some(repo.path.clone()),
            database.clone(),
            Some(session.detail.id.clone()),
            Some(turn_id),
        )
        .expect("scope"),
    );

    assert_eq!(
        registry.execute(&call(GET_REVIEW_SESSION, "{}")).status,
        ToolExecutionStatus::Success
    );
    assert_eq!(
        registry.execute(&call(GET_TURN_DETAIL, "{}")).status,
        ToolExecutionStatus::Success
    );

    let other_repo = TestRepo::new("other");
    let wrong_scope = AdwToolRegistry::new(
        ToolScope::new(
            Some(other_repo.path.clone()),
            database,
            Some(session.detail.id),
            None,
        )
        .expect("scope"),
    );
    assert_eq!(
        wrong_scope.execute(&call(GET_REVIEW_SESSION, "{}")).status,
        ToolExecutionStatus::Error
    );
}

#[test]
fn context_pack_combines_evidence_and_enforces_total_budget() {
    let repo = TestRepo::new("context");
    repo.commit_file("large.txt", "base\n");
    fs::write(repo.path.join("large.txt"), "changed line\n".repeat(2_000))
        .expect("write large diff");
    let database = repo.path.join("adw.db");
    let session = create_session(&repo, &database);
    let turn_id = session.detail.turns[0].id.clone();
    let registry = AdwToolRegistry::new(
        ToolScope::new(
            Some(repo.path.clone()),
            database,
            Some(session.detail.id),
            Some(turn_id),
        )
        .expect("scope"),
    );

    let result = registry.execute(&call(BUILD_CONTEXT_PACK, r#"{"filePaths":["large.txt"]}"#));

    assert_eq!(result.status, ToolExecutionStatus::Success);
    assert!(result.content.chars().count() <= 12_000);
    assert!(result
        .warning
        .as_deref()
        .unwrap_or_default()
        .contains("truncated"));
    let structured = result.structured_json.as_deref().unwrap_or_default();
    assert!(structured.contains("repositoryStatus"));
    assert!(structured.contains("reviewSession"));
    assert!(structured.contains("turnDetail"));
}

#[test]
fn invalid_arguments_return_structured_tool_error() {
    let repo = TestRepo::new("arguments");
    let registry = repository_registry(&repo);

    let result = registry.execute(&call(GET_FILE_DIFF, "{bad json"));

    assert_eq!(result.status, ToolExecutionStatus::Error);
    assert!(result.content.contains("Tool arguments are invalid"));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn production_registry_runs_on_multithread_runtime() {
    let repo = TestRepo::new("runtime");
    let registry = repository_registry(&repo);
    let model = ScriptedModel::new(vec![
        tool_step(call(GET_REPOSITORY_STATUS, "{}")),
        text_step("done"),
    ]);

    let output = run_agent_loop(
        AgentLoopInput::new("inspect repository"),
        AgentLoopRuntime {
            provider: &model,
            tools: &registry,
            cancel: tokio_util::sync::CancellationToken::new(),
            sink: None,
        },
    )
    .await;

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert_eq!(output.final_text, "done");
    assert_eq!(output.state.total_tool_calls, 1);
}

fn repository_registry(repo: &TestRepo) -> AdwToolRegistry {
    AdwToolRegistry::new(
        ToolScope::new(
            Some(repo.path.clone()),
            repo.path.join("adw.db"),
            None,
            None,
        )
        .expect("scope"),
    )
}

fn create_session(repo: &TestRepo, database: &Path) -> crate::models::ManualReviewSessionResult {
    let repository_path = repo.path.to_string_lossy().to_string();
    let status = get_repository_status(repository_path.clone()).expect("repository status");
    session_store::start_manual_review_session(
        database,
        CreateManualReviewSessionInput {
            repository_path,
            title: "Tool test".to_string(),
            prompt: None,
        },
        status,
    )
    .expect("create review session")
}

fn call(name: &str, arguments: &str) -> ToolCall {
    ToolCall::new(format!("call-{name}"), name, arguments)
}

fn run_git(path: &Path, args: &[&str]) {
    let output = Command::new("git")
        .args(args)
        .current_dir(path)
        .output()
        .expect("run git");
    assert!(
        output.status.success(),
        "git {args:?} failed: {}",
        String::from_utf8_lossy(&output.stderr)
    );
}
