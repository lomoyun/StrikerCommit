use std::fs;
use std::path::{Path, PathBuf};
use std::time::Instant;

use crate::models::{
    CodexSessionSummary, FileChange, FileChangeStatus, RepositoryStatus, SessionTurn,
    TurnEventCounts, TurnFileChange,
};
use crate::storage::session_store::{get_review_session, start_codex_review_session};
use crate::storage::session_summary_store::list_review_sessions;
use crate::storage::session_turn_store::get_review_session_turn;
use crate::storage::task_store::unique_id;

const FILES_PER_TURN: u32 = 21;
const SESSION_COUNT: u32 = 8;
const STATUS_FILE_COUNT: u32 = 64;
const TEST_BRANCH: &str = "main";
const TEST_HEAD: &str = "abc1234";
const TEST_TIMESTAMP: &str = "1765321200";
const TURNS_PER_SESSION: u32 = 16;

#[test]
fn session_loading_records_timing_metrics() {
    let path = test_database_path("loading-metrics");
    let fixture = LoadingFixture {
        files_per_turn: FILES_PER_TURN,
        repository_path: test_repository_path(),
        session_count: SESSION_COUNT,
        turns_per_session: TURNS_PER_SESSION,
    };

    seed_large_sessions(&path, &fixture);
    let (summaries, list_ms) = measure(|| {
        list_review_sessions(&path, Some(fixture.repository_path.clone()))
            .expect("summaries should load")
    });
    let (detail, detail_ms) =
        measure(|| get_review_session(&path, summaries[0].id.clone()).expect("detail should load"));
    let (turn, turn_detail_ms) = measure(|| {
        get_review_session_turn(
            &path,
            detail.detail.id.clone(),
            detail.detail.turns[0].id.clone(),
        )
        .expect("full turn should load")
    });

    assert_eq!(fixture.session_count as usize, summaries.len());
    assert_eq!(
        fixture.turns_per_session as usize,
        detail.detail.turns.len()
    );
    assert_eq!(fixture.files_per_turn as usize, turn.changed_files.len());
    write_loading_metrics(LoadingMetrics {
        detail_ms,
        files_per_turn: fixture.files_per_turn,
        list_ms,
        session_count: fixture.session_count,
        turn_detail_ms,
        turns_per_session: fixture.turns_per_session,
    });
}

struct LoadingFixture {
    files_per_turn: u32,
    repository_path: String,
    session_count: u32,
    turns_per_session: u32,
}

fn seed_large_sessions(path: &Path, fixture: &LoadingFixture) {
    for index in 0..fixture.session_count {
        start_codex_review_session(
            path,
            codex_summary(index, &fixture.repository_path, fixture.turns_per_session),
            synthetic_turns(fixture.turns_per_session, fixture.files_per_turn),
            repository_status(
                &fixture.repository_path,
                synthetic_changes(STATUS_FILE_COUNT),
            ),
        )
        .expect("large session fixture should seed");
    }
}

fn measure<T>(load: impl FnOnce() -> T) -> (T, f64) {
    let started = Instant::now();
    let result = load();
    (result, started.elapsed().as_micros() as f64 / 1000.0)
}

fn codex_summary(index: u32, repository_path: &str, turn_count: u32) -> CodexSessionSummary {
    CodexSessionSummary {
        id: format!("codex-session-{index}"),
        title: format!("Codex performance {index}"),
        repository_path: repository_path.to_string(),
        started_at: TEST_TIMESTAMP.to_string(),
        updated_at: (TEST_TIMESTAMP.parse::<u32>().expect("timestamp") + index).to_string(),
        originator: Some("codex-tui".to_string()),
        model_provider: Some("openai".to_string()),
        cli_version: Some("0.139.0".to_string()),
        turn_count,
    }
}

fn synthetic_turns(turn_count: u32, files_per_turn: u32) -> Vec<SessionTurn> {
    (0..turn_count)
        .map(|index| SessionTurn {
            id: String::new(),
            session_id: String::new(),
            index: index + 1,
            user_message_summary: format!("User turn {index}"),
            assistant_message_summary: format!("Assistant turn {index}"),
            started_at: TEST_TIMESTAMP.to_string(),
            ended_at: None,
            commands: Vec::new(),
            changed_files: synthetic_turn_files(index, files_per_turn),
            transcript: Vec::new(),
            events: Vec::new(),
            event_counts: TurnEventCounts::default(),
            analysis_snapshot: None,
            status: "completed".to_string(),
        })
        .collect()
}

fn synthetic_turn_files(turn_index: u32, count: u32) -> Vec<TurnFileChange> {
    (0..count)
        .map(|index| TurnFileChange {
            path: format!("src/perf/turn_{turn_index}/file_{index}.ts"),
            status: FileChangeStatus::Modified,
            additions: 2,
            deletions: 1,
            reason: Some("performance fixture".to_string()),
            diff_snapshot: None,
        })
        .collect()
}

fn synthetic_changes(count: u32) -> Vec<FileChange> {
    (0..count)
        .map(|index| change(&format!("src/perf/file_{index}.ts"), 2, 1))
        .collect()
}

fn repository_status(repository_path: &str, changes: Vec<FileChange>) -> RepositoryStatus {
    RepositoryStatus {
        path: repository_path.to_string(),
        branch: TEST_BRANCH.to_string(),
        head: TEST_HEAD.to_string(),
        is_dirty: !changes.is_empty(),
        scan_started_at: TEST_TIMESTAMP.to_string(),
        scan_duration_ms: 4,
        changes,
        warnings: Vec::new(),
    }
}

fn change(path: &str, additions: u32, deletions: u32) -> FileChange {
    FileChange {
        path: path.to_string(),
        status: FileChangeStatus::Modified,
        is_binary: false,
        additions,
        deletions,
    }
}

fn test_repository_path() -> String {
    std::env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .display()
        .to_string()
}

struct LoadingMetrics {
    detail_ms: f64,
    files_per_turn: u32,
    list_ms: f64,
    session_count: u32,
    turn_detail_ms: f64,
    turns_per_session: u32,
}

fn write_loading_metrics(metrics: LoadingMetrics) {
    let path = loading_metrics_path();
    fs::create_dir_all(path.parent().expect("metrics path should have parent"))
        .expect("metrics directory should be created");
    let value = serde_json::json!({
        "detailMs": metrics.detail_ms,
        "filesPerTurn": metrics.files_per_turn,
        "listMs": metrics.list_ms,
        "sessionCount": metrics.session_count,
        "turnDetailMs": metrics.turn_detail_ms,
        "turnsPerSession": metrics.turns_per_session,
    });
    fs::write(
        &path,
        serde_json::to_string_pretty(&value).expect("metrics should serialize"),
    )
    .expect("metrics should be written");
    println!("session loading metrics: {}", value);
}

fn loading_metrics_path() -> PathBuf {
    std::env::var_os("CARGO_TARGET_DIR")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("target"))
        .join("session-loading-metrics.json")
}

fn test_database_path(name: &str) -> PathBuf {
    std::env::temp_dir().join(format!(
        "striker-commit-session-{name}-{}.sqlite",
        unique_id("test")
    ))
}
