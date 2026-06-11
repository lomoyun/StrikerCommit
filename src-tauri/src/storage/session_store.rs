use std::path::Path;

use rusqlite::{params, Connection};

use crate::error::AppError;
use crate::models::{
    CreateManualReviewSessionInput, FileChange, GitSnapshotRecord, ManualReviewSessionResult,
    RepositoryStatus, ReviewFileDecisionRecord, ReviewSessionDetails, ReviewSessionSummary,
};
use crate::storage::session_classification::{group_for, review_status_for, role_for, status_to_str};
use crate::storage::migrations::open_database;
use crate::storage::task_store::unique_id;

const EMPTY_JSON: &str = "{\"schemaVersion\":1}";

pub fn start_manual_review_session(
    database_path: &Path,
    input: CreateManualReviewSessionInput,
    git_status: RepositoryStatus,
) -> Result<ManualReviewSessionResult, AppError> {
    validate_start_input(&input)?;
    let mut connection = open_database(database_path)?;
    let now = utc_timestamp();
    let agent_session_id = unique_id("agent-session");
    let before_snapshot_id = unique_id("git-snapshot");
    let review_session_id = unique_id("review-session");

    let transaction = connection.transaction().map_err(to_storage_error)?;
    transaction.execute(
        "INSERT INTO agent_sessions
         (id, title, prompt, agent_name, agent_source, repository_path, branch_at_start, base_commit, status, started_at, ended_at)
         VALUES (?1, ?2, ?3, 'Manual Activity', 'manual', ?4, ?5, ?6, 'running', ?7, NULL)",
        params![
            agent_session_id,
            input.title.trim(),
            input.prompt,
            git_status.path,
            git_status.branch,
            git_status.head,
            now
        ],
    ).map_err(to_storage_error)?;
    insert_snapshot(&transaction, &before_snapshot_id, &agent_session_id, &git_status, "before", &now)?;
    transaction.execute(
        "INSERT INTO review_sessions
         (id, agent_session_id, before_snapshot_id, current_snapshot_id, status, risk_assessment_json, commit_plan_json, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?3, 'reviewing', ?4, ?5, ?6, ?6)",
        params![review_session_id, agent_session_id, before_snapshot_id, EMPTY_JSON, EMPTY_JSON, now],
    ).map_err(to_storage_error)?;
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
    let snapshot_id = unique_id("git-snapshot");
    let now = utc_timestamp();

    let transaction = connection.transaction().map_err(to_storage_error)?;
    insert_snapshot(&transaction, &snapshot_id, &agent_session_id, &git_status, "current", &now)?;
    transaction.execute(
        "UPDATE review_sessions
         SET current_snapshot_id = ?1, status = ?2, updated_at = ?3
         WHERE id = ?4",
        params![snapshot_id, review_status_for(&git_status), now, review_session_id],
    ).map_err(to_storage_error)?;
    upsert_decisions(&transaction, &review_session_id, &git_status.changes, &now)?;
    transaction.commit().map_err(to_storage_error)?;

    get_review_session(database_path, review_session_id)
}

pub fn list_review_sessions(
    database_path: &Path,
    repository_path: Option<String>,
) -> Result<Vec<ReviewSessionSummary>, AppError> {
    let connection = open_database(database_path)?;
    let mut statement = connection.prepare(
        "SELECT r.id, a.title, r.status, s.repository_path, s.branch, s.head_commit,
                s.is_dirty, s.changed_files_json, r.updated_at
         FROM review_sessions r
         JOIN agent_sessions a ON a.id = r.agent_session_id
         JOIN git_snapshots s ON s.id = r.current_snapshot_id
         ORDER BY r.updated_at DESC",
    ).map_err(to_storage_error)?;
    let rows = statement.query_map([], map_summary_row).map_err(to_storage_error)?;
    let mut summaries = rows.collect::<Result<Vec<_>, _>>().map_err(to_storage_error)?;

    if let Some(path) = repository_path {
        summaries.retain(|summary| summary.repository_path == path);
    }

    Ok(summaries)
}

pub fn get_review_session(
    database_path: &Path,
    review_session_id: String,
) -> Result<ManualReviewSessionResult, AppError> {
    let connection = open_database(database_path)?;
    let detail = connection.query_row(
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
    ).map_err(to_storage_error)?;
    let decisions = list_decisions(&connection, &detail.id)?;

    Ok(ManualReviewSessionResult { detail: ReviewSessionDetails { review_files: decisions, ..detail } })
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

fn upsert_decisions(
    connection: &Connection,
    review_session_id: &str,
    changes: &[FileChange],
    now: &str,
) -> Result<(), AppError> {
    for change in changes {
        connection.execute(
            "INSERT INTO review_file_decisions
             (review_session_id, path, status, group_name, role, decision, reason, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, COALESCE((SELECT decision FROM review_file_decisions WHERE review_session_id = ?1 AND path = ?2), 'pending'), NULL, ?6)
             ON CONFLICT(review_session_id, path) DO UPDATE SET status = excluded.status, group_name = excluded.group_name, role = excluded.role, updated_at = excluded.updated_at",
            params![review_session_id, change.path, status_to_str(&change.status), group_for(&change.path), role_for(&change.path), now],
        ).map_err(to_storage_error)?;
    }

    Ok(())
}

fn list_decisions(
    connection: &Connection,
    review_session_id: &str,
) -> Result<Vec<ReviewFileDecisionRecord>, AppError> {
    let mut statement = connection.prepare(
        "SELECT path, status, group_name, role, decision, reason, updated_at
         FROM review_file_decisions
         WHERE review_session_id = ?1
         ORDER BY path ASC",
    ).map_err(to_storage_error)?;

    let decisions = statement.query_map(params![review_session_id], |row| Ok(ReviewFileDecisionRecord {
        path: row.get(0)?,
        status: row.get(1)?,
        group_name: row.get(2)?,
        role: row.get(3)?,
        decision: row.get(4)?,
        reason: row.get(5)?,
        updated_at: row.get(6)?,
    })).map_err(to_storage_error)?.collect::<Result<Vec<_>, _>>().map_err(to_storage_error)?;

    Ok(decisions)
}

fn find_agent_session_id(connection: &Connection, review_session_id: &str) -> Result<String, AppError> {
    connection.query_row(
        "SELECT agent_session_id FROM review_sessions WHERE id = ?1",
        params![review_session_id],
        |row| row.get(0),
    ).map_err(to_storage_error)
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

fn map_summary_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ReviewSessionSummary> {
    let changes_json: String = row.get(7)?;
    let changes = parse_changes(&changes_json)?;

    Ok(ReviewSessionSummary {
        id: row.get(0)?,
        title: row.get(1)?,
        status: row.get(2)?,
        repository_path: row.get(3)?,
        branch: row.get(4)?,
        head_commit: row.get(5)?,
        is_dirty: row.get::<_, i64>(6)? != 0,
        file_count: changes.len() as u32,
        additions: changes.iter().map(|change| change.additions).sum(),
        deletions: changes.iter().map(|change| change.deletions).sum(),
        updated_at: row.get(8)?,
    })
}

fn map_detail_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ReviewSessionDetails> {
    Ok(ReviewSessionDetails {
        id: row.get(0)?,
        status: row.get(1)?,
        created_at: row.get(2)?,
        updated_at: row.get(3)?,
        agent_session_id: row.get(4)?,
        title: row.get(5)?,
        prompt: row.get(6)?,
        agent_name: row.get(7)?,
        agent_source: row.get(8)?,
        repository_path: row.get(9)?,
        branch_at_start: row.get(10)?,
        base_commit: row.get(11)?,
        agent_status: row.get(12)?,
        started_at: row.get(13)?,
        ended_at: row.get(14)?,
        before_snapshot: snapshot_from_row(row, 15)?,
        current_snapshot: snapshot_from_row(row, 22)?,
        review_files: Vec::new(),
    })
}

fn snapshot_from_row(row: &rusqlite::Row<'_>, offset: usize) -> rusqlite::Result<GitSnapshotRecord> {
    let changes_json: String = row.get(offset + 5)?;
    Ok(GitSnapshotRecord {
        id: row.get(offset)?,
        repository_path: row.get(offset + 1)?,
        branch: row.get(offset + 2)?,
        head_commit: row.get(offset + 3)?,
        is_dirty: row.get::<_, i64>(offset + 4)? != 0,
        changed_files: parse_changes(&changes_json)?,
        captured_at: row.get(offset + 6)?,
    })
}

fn parse_changes(value: &str) -> rusqlite::Result<Vec<FileChange>> {
    serde_json::from_str(value)
        .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))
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
