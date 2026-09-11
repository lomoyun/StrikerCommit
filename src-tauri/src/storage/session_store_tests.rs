use rusqlite::Connection;

use crate::models::{
    CreateManualReviewSessionInput, FileChange, FileChangeStatus, RepositoryStatus,
    ReviewSessionLoadTier, SessionTurn,
};
use crate::storage::migrations::initialize_database;
use crate::storage::session_store::{
    get_review_session, get_review_session_shell, refresh_review_session,
    start_codex_review_session, start_manual_review_session,
};
use crate::storage::session_summary_store::list_review_sessions;
use crate::storage::session_turn_store::{get_review_session_turn, list_review_session_turns};
use crate::storage::task_store::unique_id;

fn test_database_path(name: &str) -> std::path::PathBuf {
    std::env::temp_dir().join(format!(
        "striker-commit-session-{name}-{}.sqlite",
        unique_id("test")
    ))
}

#[test]
fn session_migrations_are_idempotent() {
    let path = test_database_path("migration");

    initialize_database(&path).expect("fresh migration should work");
    initialize_database(&path).expect("second migration should work");

    let connection = Connection::open(&path).expect("test database should open");
    let version_count: u32 = connection
        .query_row("SELECT COUNT(*) FROM schema_migrations", [], |row| {
            row.get(0)
        })
        .expect("schema_migrations should exist");

    assert_eq!(10, version_count);
}

#[test]
fn manual_review_session_round_trip() {
    let path = test_database_path("round-trip");
    let initial_status = repository_status(vec![change(
        "src/app/App.tsx",
        FileChangeStatus::Modified,
        8,
        2,
    )]);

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
    assert_eq!(1, created.detail.turns.len());
    assert_eq!(
        "Manual session created",
        created.detail.turns[0].user_message_summary
    );
    assert!(created.detail.turns[0].changed_files[0]
        .diff_snapshot
        .is_none());
    assert!(created.detail.turns[0].analysis_snapshot.is_some());

    let summaries = list_review_sessions(&path, None).expect("sessions should list");
    assert_eq!(1, summaries.len());
    assert_eq!("Manual review", summaries[0].title);
    assert_eq!(1, summaries[0].turn_count);
    assert_eq!(1, summaries[0].file_count);
    assert_eq!(8, summaries[0].additions);
    assert_eq!(2, summaries[0].deletions);
    let normalized = created.detail.repository_path.replace('\\', "/");
    let normalized_summaries =
        list_review_sessions(&path, Some(normalized)).expect("normalized path should list");
    assert_eq!(1, normalized_summaries.len());

    let refreshed_status = repository_status(vec![
        change("src/app/App.tsx", FileChangeStatus::Modified, 10, 2),
        change("src-tauri/src/lib.rs", FileChangeStatus::Modified, 3, 1),
    ]);
    let refreshed = refresh_review_session(&path, created.detail.id.clone(), refreshed_status)
        .expect("session should refresh");

    assert_eq!(2, refreshed.detail.current_snapshot.changed_files.len());
    assert_eq!(2, refreshed.detail.review_files.len());
    assert_eq!(2, refreshed.detail.turns.len());
    assert!(refreshed.detail.turns[1].changed_files[0]
        .diff_snapshot
        .is_none());
    assert!(refreshed.detail.turns[1].analysis_snapshot.is_some());

    let turns = list_review_session_turns(&path, created.detail.id.clone())
        .expect("light turns should list");
    assert_eq!(2, turns.len());
    assert!(turns[1].changed_files[0].diff_snapshot.is_none());

    let turn_detail =
        get_review_session_turn(&path, created.detail.id.clone(), turns[1].id.clone())
            .expect("full turn should load on demand");
    assert!(turn_detail.changed_files[0].diff_snapshot.is_some());

    let detail = get_review_session(&path, created.detail.id).expect("session should load");
    assert_eq!("manual", detail.detail.agent_source);
    assert_eq!(2, detail.detail.current_snapshot.changed_files.len());
}

#[test]
fn review_session_shell_uses_lightweight_turns() {
    let path = test_database_path("shell");
    let status = repository_status(vec![change(
        "src/app/App.tsx",
        FileChangeStatus::Modified,
        4,
        1,
    )]);
    let created = start_codex_review_session(
        &path,
        codex_summary(&status.path),
        vec![codex_turn("codex-session:turn:1")],
        status,
    )
    .expect("fixture session should import");

    let result = get_review_session_shell(&path, created.detail.id).expect("shell should load");
    let shell = result.shell;

    assert!(matches!(result.load_tier, ReviewSessionLoadTier::Shell));
    assert_eq!("Codex duplicate", shell.title);
    assert!(shell
        .turns
        .iter()
        .any(|turn| turn.id == "codex-session:turn:1"));
    assert!(shell.turns.iter().all(|turn| turn
        .changed_files
        .iter()
        .all(|file| file.diff_snapshot.is_none())));
    assert!(get_review_session_shell(&path, "missing-session".to_string()).is_err());
}

#[test]
fn codex_review_session_uses_codex_source() {
    let path = test_database_path("codex");
    let status = repository_status(vec![change(
        "src/app/App.tsx",
        FileChangeStatus::Modified,
        4,
        1,
    )]);

    let created = start_codex_review_session(
        &path,
        crate::models::CodexSessionSummary {
            id: "019eaf63-d11b-7532-b36c-ca1f53a8151b".to_string(),
            title: "Codex 019eaf63".to_string(),
            repository_path: status.path.clone(),
            started_at: "1765321200".to_string(),
            updated_at: "1765321300".to_string(),
            originator: Some("codex-tui".to_string()),
            model_provider: Some("openai".to_string()),
            cli_version: Some("0.139.0".to_string()),
            turn_count: 12,
        },
        Vec::new(),
        status,
    )
    .expect("codex session should import");

    assert_eq!("Codex", created.detail.agent_name);
    assert_eq!("codex", created.detail.agent_source);
    assert_eq!(1, created.detail.turns.len());
    assert!(created
        .detail
        .prompt
        .unwrap_or_default()
        .contains("019eaf63"));
}

#[test]
fn duplicate_codex_turn_ids_are_scoped_by_review_session() {
    let path = test_database_path("duplicate-turns");
    let status = repository_status(vec![change(
        "src/app/App.tsx",
        FileChangeStatus::Modified,
        4,
        1,
    )]);
    let summary = codex_summary(&status.path);

    let first = start_codex_review_session(
        &path,
        summary.clone(),
        vec![codex_turn("codex-session:turn:1")],
        status.clone(),
    )
    .expect("first codex session should import");
    let second = start_codex_review_session(
        &path,
        summary,
        vec![codex_turn("codex-session:turn:1")],
        status,
    )
    .expect("duplicate turn id should be scoped per review session");

    assert_ne!(first.detail.id, second.detail.id);
    assert_eq!("codex-session:turn:1", first.detail.turns[0].id);
    assert_eq!("codex-session:turn:1", second.detail.turns[0].id);
}

#[test]
fn migration_rebuilds_legacy_global_turn_id_table() {
    let path = test_database_path("legacy-turn-table");
    let status = repository_status(vec![change(
        "src/app/App.tsx",
        FileChangeStatus::Modified,
        4,
        1,
    )]);

    for _ in 0..2 {
        start_codex_review_session(
            &path,
            codex_summary(&status.path),
            vec![codex_turn("codex-session:turn:1")],
            status.clone(),
        )
        .expect("fixture session should import");
    }

    let connection = Connection::open(&path).expect("test database should open");
    connection
        .execute("DROP TABLE review_session_turns", [])
        .expect("derived turn table should drop");
    connection
        .execute_batch(LEGACY_TURN_TABLE_SQL)
        .expect("legacy table should be created");
    drop(connection);

    initialize_database(&path).expect("migration should rebuild derived turn table");
    let connection = Connection::open(&path).expect("test database should reopen");
    let row_count: u32 = connection
        .query_row("SELECT COUNT(*) FROM review_session_turns", [], |row| {
            row.get(0)
        })
        .expect("turn rows should be rebuilt");

    assert_eq!(4, row_count);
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

const LEGACY_TURN_TABLE_SQL: &str = "
    CREATE TABLE review_session_turns (
        id TEXT PRIMARY KEY,
        review_session_id TEXT NOT NULL,
        turn_index INTEGER NOT NULL,
        user_message_summary TEXT NOT NULL,
        assistant_message_summary TEXT NOT NULL,
        started_at TEXT NOT NULL,
        ended_at TEXT,
        status TEXT NOT NULL,
        command_count INTEGER NOT NULL,
        file_count INTEGER NOT NULL,
        additions INTEGER NOT NULL,
        deletions INTEGER NOT NULL,
        files_json TEXT NOT NULL,
        commands_json TEXT NOT NULL,
        analysis_json TEXT NOT NULL,
        turn_json TEXT NOT NULL,
        UNIQUE(review_session_id, turn_index)
    );
";

fn codex_summary(repository_path: &str) -> crate::models::CodexSessionSummary {
    crate::models::CodexSessionSummary {
        id: "codex-session".to_string(),
        title: "Codex duplicate".to_string(),
        repository_path: repository_path.to_string(),
        started_at: "1765321200".to_string(),
        updated_at: "1765321300".to_string(),
        originator: Some("codex-tui".to_string()),
        model_provider: Some("openai".to_string()),
        cli_version: Some("0.139.0".to_string()),
        turn_count: 1,
    }
}

fn codex_turn(id: &str) -> SessionTurn {
    SessionTurn {
        id: id.to_string(),
        session_id: String::new(),
        index: 1,
        user_message_summary: "User".to_string(),
        assistant_message_summary: "Assistant".to_string(),
        started_at: "1765321200".to_string(),
        ended_at: None,
        commands: Vec::new(),
        changed_files: Vec::new(),
        transcript: Vec::new(),
        events: Vec::new(),
        event_counts: Default::default(),
        analysis_snapshot: None,
        status: "completed".to_string(),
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
