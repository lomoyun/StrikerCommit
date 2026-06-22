use std::path::Path;

use rusqlite::{params, Connection};

use crate::error::AppError;
use crate::models::{
    CodexSessionSummary, CreateManualReviewSessionInput, ManualReviewSessionResult,
    RepositoryStatus, ReviewSessionDetails, ReviewSessionLoadTier, ReviewSessionShell,
    ReviewSessionShellResult, SessionTurn, SessionTurnShell,
};
use crate::storage::migrations::open_database;
use crate::storage::session_classification::review_status_for;
use crate::storage::session_decisions::{list_decisions, upsert_decisions};
use crate::storage::session_metrics::SessionMetrics;
use crate::storage::session_rows::map_detail_row;
use crate::storage::session_turn_store::{list_light_turns, replace_turn_rows};
use crate::storage::session_turns::{append_refresh_turn, find_turns, normalize_turns};
use crate::storage::task_store::unique_id;

const EMPTY_JSON: &str = "{\"schemaVersion\":1}";

struct ReviewSessionSeed {
    title: String,
    prompt: Option<String>,
    agent_name: String,
    agent_source: String,
    started_at: String,
    turns: Vec<SessionTurn>,
}

pub fn start_manual_review_session(
    database_path: &Path,
    input: CreateManualReviewSessionInput,
    git_status: RepositoryStatus,
) -> Result<ManualReviewSessionResult, AppError> {
    validate_start_input(&input)?;
    let seed = ReviewSessionSeed {
        title: input.title.trim().to_string(),
        prompt: input.prompt,
        agent_name: "Manual Activity".to_string(),
        agent_source: "manual".to_string(),
        started_at: utc_timestamp(),
        turns: Vec::new(),
    };

    start_review_session(database_path, seed, git_status)
}

pub fn start_codex_review_session(
    database_path: &Path,
    codex_session: CodexSessionSummary,
    turns: Vec<SessionTurn>,
    git_status: RepositoryStatus,
) -> Result<ManualReviewSessionResult, AppError> {
    let seed = ReviewSessionSeed {
        title: codex_session.title,
        prompt: Some(format!("Imported Codex session {}", codex_session.id)),
        agent_name: "Codex".to_string(),
        agent_source: "codex".to_string(),
        started_at: codex_session.updated_at,
        turns,
    };

    start_review_session(database_path, seed, git_status)
}

fn start_review_session(
    database_path: &Path,
    seed: ReviewSessionSeed,
    git_status: RepositoryStatus,
) -> Result<ManualReviewSessionResult, AppError> {
    let mut connection = open_database(database_path)?;
    let now = seed.started_at.clone();
    let agent_session_id = unique_id("agent-session");
    let before_snapshot_id = unique_id("git-snapshot");
    let review_session_id = unique_id("review-session");
    let turns = normalize_turns(
        &review_session_id,
        seed.turns,
        "Manual session created",
        "Current repository snapshot captured",
        &git_status.path,
        &git_status.changes,
        &now,
    )?;
    let metrics = SessionMetrics::from_changes_and_turns(&git_status.changes, &turns);

    let transaction = connection.transaction().map_err(to_storage_error)?;
    transaction.execute(
        "INSERT INTO agent_sessions
         (id, title, prompt, agent_name, agent_source, repository_path, branch_at_start, base_commit, status, started_at, ended_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'running', ?9, NULL)",
        params![
            agent_session_id,
            seed.title,
            seed.prompt,
            seed.agent_name,
            seed.agent_source,
            git_status.path,
            git_status.branch,
            git_status.head,
            now
        ],
    ).map_err(to_storage_error)?;
    insert_snapshot(
        &transaction,
        &before_snapshot_id,
        &agent_session_id,
        &git_status,
        "before",
        &now,
    )?;
    transaction
        .execute(
            "INSERT INTO review_sessions
         (id, agent_session_id, before_snapshot_id, current_snapshot_id, status,
          risk_assessment_json, commit_plan_json, created_at, updated_at, turns_json,
          file_count, additions, deletions, turn_count)
         VALUES (?1, ?2, ?3, ?3, 'reviewing', ?4, ?5, ?6, ?6, ?7, ?8, ?9, ?10, ?11)",
            params![
                review_session_id,
                agent_session_id,
                before_snapshot_id,
                EMPTY_JSON,
                EMPTY_JSON,
                now,
                serde_json::to_string(&turns).map_err(to_storage_error)?,
                metrics.file_count,
                metrics.additions,
                metrics.deletions,
                metrics.turn_count
            ],
        )
        .map_err(to_storage_error)?;
    replace_turn_rows(&transaction, &review_session_id, &turns)?;
    upsert_decisions(&transaction, &review_session_id, &git_status.changes, &now)?;
    transaction.commit().map_err(to_storage_error)?;

    get_review_session(database_path, review_session_id)
}

pub fn refresh_review_session(
    database_path: &Path,
    review_session_id: String,
    git_status: RepositoryStatus,
) -> Result<ManualReviewSessionResult, AppError> {
    if review_session_id.trim().is_empty() {
        return Err(AppError::validation(
            "Review session id is required",
            "refresh_review_session received an empty id",
        ));
    }

    let mut connection = open_database(database_path)?;
    let agent_session_id = find_agent_session_id(&connection, &review_session_id)?;
    let existing_turns = find_turns(&connection, &review_session_id)?;
    let snapshot_id = unique_id("git-snapshot");
    let now = utc_timestamp();
    let turns = append_refresh_turn(
        &review_session_id,
        existing_turns,
        &git_status.path,
        &git_status.changes,
        &now,
    )?;
    let metrics = SessionMetrics::from_changes_and_turns(&git_status.changes, &turns);

    let transaction = connection.transaction().map_err(to_storage_error)?;
    insert_snapshot(
        &transaction,
        &snapshot_id,
        &agent_session_id,
        &git_status,
        "current",
        &now,
    )?;
    transaction
        .execute(
            "UPDATE review_sessions
         SET current_snapshot_id = ?1, status = ?2, updated_at = ?3, turns_json = ?4,
             file_count = ?5, additions = ?6, deletions = ?7, turn_count = ?8
         WHERE id = ?9",
            params![
                snapshot_id,
                review_status_for(&git_status),
                now,
                serde_json::to_string(&turns).map_err(to_storage_error)?,
                metrics.file_count,
                metrics.additions,
                metrics.deletions,
                metrics.turn_count,
                review_session_id
            ],
        )
        .map_err(to_storage_error)?;
    replace_turn_rows(&transaction, &review_session_id, &turns)?;
    upsert_decisions(&transaction, &review_session_id, &git_status.changes, &now)?;
    transaction.commit().map_err(to_storage_error)?;

    get_review_session(database_path, review_session_id)
}

pub fn get_review_session(
    database_path: &Path,
    review_session_id: String,
) -> Result<ManualReviewSessionResult, AppError> {
    let detail = load_review_session_detail(database_path, review_session_id)?;

    Ok(ManualReviewSessionResult { detail })
}

pub fn get_review_session_shell(
    database_path: &Path,
    review_session_id: String,
) -> Result<ReviewSessionShellResult, AppError> {
    let detail = load_review_session_detail(database_path, review_session_id)?;

    Ok(ReviewSessionShellResult {
        load_tier: ReviewSessionLoadTier::Shell,
        shell: shell_from_detail(detail),
    })
}

pub fn get_review_session_repository_path(
    database_path: &Path,
    review_session_id: &str,
) -> Result<String, AppError> {
    let connection = open_database(database_path)?;
    connection
        .query_row(
            "SELECT a.repository_path
             FROM review_sessions r
             JOIN agent_sessions a ON a.id = r.agent_session_id
             WHERE r.id = ?1",
            params![review_session_id],
            |row| row.get(0),
        )
        .map_err(to_storage_error)
}

fn load_review_session_detail(
    database_path: &Path,
    review_session_id: String,
) -> Result<ReviewSessionDetails, AppError> {
    let connection = open_database(database_path)?;
    let detail = connection
        .query_row(
            "SELECT r.id, r.status, r.created_at, r.updated_at,
                a.id, a.title, a.prompt, a.agent_name, a.agent_source, a.repository_path,
                a.branch_at_start, a.base_commit, a.status, a.started_at, a.ended_at,
                before_s.id, before_s.repository_path, before_s.branch, before_s.head_commit,
                before_s.is_dirty, before_s.changed_files_json, before_s.captured_at,
                current_s.id, current_s.repository_path, current_s.branch, current_s.head_commit,
                current_s.is_dirty, current_s.changed_files_json, current_s.captured_at
         FROM review_sessions r
         JOIN agent_sessions a ON a.id = r.agent_session_id
         JOIN git_snapshots before_s ON before_s.id = r.before_snapshot_id
         JOIN git_snapshots current_s ON current_s.id = r.current_snapshot_id
         WHERE r.id = ?1",
            params![review_session_id],
            map_detail_row,
        )
        .map_err(to_storage_error)?;
    let decisions = list_decisions(&connection, &detail.id)?;
    let turns = list_light_turns(&connection, &detail.id)?;

    Ok(ReviewSessionDetails {
        review_files: decisions,
        turns,
        ..detail
    })
}

fn shell_from_detail(detail: ReviewSessionDetails) -> ReviewSessionShell {
    ReviewSessionShell {
        id: detail.id,
        status: detail.status,
        created_at: detail.created_at,
        updated_at: detail.updated_at,
        agent_session_id: detail.agent_session_id,
        title: detail.title,
        agent_name: detail.agent_name,
        agent_source: detail.agent_source,
        repository_path: detail.repository_path,
        branch_at_start: detail.branch_at_start,
        base_commit: detail.base_commit,
        agent_status: detail.agent_status,
        started_at: detail.started_at,
        ended_at: detail.ended_at,
        before_snapshot: detail.before_snapshot,
        current_snapshot: detail.current_snapshot,
        review_files: detail.review_files,
        turns: detail.turns.into_iter().map(shell_turn_from).collect(),
    }
}

fn shell_turn_from(turn: SessionTurn) -> SessionTurnShell {
    SessionTurnShell {
        id: turn.id,
        session_id: turn.session_id,
        index: turn.index,
        user_message_summary: turn.user_message_summary,
        assistant_message_summary: turn.assistant_message_summary,
        started_at: turn.started_at,
        ended_at: turn.ended_at,
        changed_files: turn.changed_files,
        event_counts: turn.event_counts,
        status: turn.status,
    }
}

fn insert_snapshot(
    connection: &Connection,
    snapshot_id: &str,
    agent_session_id: &str,
    status: &RepositoryStatus,
    purpose: &str,
    now: &str,
) -> Result<(), AppError> {
    let changes_json = serde_json::to_string(&status.changes).map_err(to_storage_error)?;
    connection.execute(
        "INSERT INTO git_snapshots
         (id, agent_session_id, repository_path, branch, head_commit, is_dirty, changed_files_json, captured_at, purpose)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
        params![snapshot_id, agent_session_id, status.path, status.branch, status.head, status.is_dirty, changes_json, now, purpose],
    ).map_err(to_storage_error)?;

    Ok(())
}

fn find_agent_session_id(
    connection: &Connection,
    review_session_id: &str,
) -> Result<String, AppError> {
    connection
        .query_row(
            "SELECT agent_session_id FROM review_sessions WHERE id = ?1",
            params![review_session_id],
            |row| row.get(0),
        )
        .map_err(to_storage_error)
}

fn validate_start_input(input: &CreateManualReviewSessionInput) -> Result<(), AppError> {
    if input.repository_path.trim().is_empty() || input.title.trim().is_empty() {
        return Err(AppError::validation(
            "Repository path and title are required",
            "start_manual_review_session received empty input",
        ));
    }

    Ok(())
}

fn utc_timestamp() -> String {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_secs().to_string())
        .unwrap_or_else(|_| "0".to_string())
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage("Local session storage failed", error.to_string())
}
