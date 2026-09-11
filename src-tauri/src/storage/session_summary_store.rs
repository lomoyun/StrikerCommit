use std::path::Path;

use rusqlite::{params, Connection};

use crate::error::AppError;
use crate::models::ReviewSessionSummary;
use crate::storage::migrations::open_database;
use crate::storage::session_rows::map_summary_row;

const SUMMARY_SELECT_SQL: &str = "SELECT r.id, a.title, r.status, s.repository_path,
    s.branch, s.head_commit, before_s.head_commit, s.is_dirty, r.file_count, r.additions,
    r.deletions, r.turn_count, r.updated_at, a.agent_name, a.agent_source
 FROM review_sessions r
 JOIN agent_sessions a ON a.id = r.agent_session_id
 JOIN git_snapshots before_s ON before_s.id = r.before_snapshot_id
 JOIN git_snapshots s ON s.id = r.current_snapshot_id";

pub fn list_review_sessions(
    database_path: &Path,
    repository_path: Option<String>,
) -> Result<Vec<ReviewSessionSummary>, AppError> {
    let connection = open_database(database_path)?;
    match repository_path.filter(|path| !path.trim().is_empty()) {
        Some(path) => list_for_path(&connection, &path),
        None => list_all(&connection),
    }
}

fn list_all(connection: &Connection) -> Result<Vec<ReviewSessionSummary>, AppError> {
    let sql = format!("{SUMMARY_SELECT_SQL} ORDER BY r.updated_at DESC");
    let mut statement = connection.prepare(&sql).map_err(to_storage_error)?;
    let rows = statement
        .query_map([], map_summary_row)
        .map_err(to_storage_error)?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)
}

fn list_for_path(
    connection: &Connection,
    repository_path: &str,
) -> Result<Vec<ReviewSessionSummary>, AppError> {
    let normalized = repository_path.replace('\\', "/");
    let sql = format!(
        "{SUMMARY_SELECT_SQL} WHERE s.repository_path = ?1 OR REPLACE(s.repository_path, '\\', '/') = ?2 ORDER BY r.updated_at DESC"
    );
    let mut statement = connection.prepare(&sql).map_err(to_storage_error)?;
    let rows = statement
        .query_map(params![repository_path, normalized], map_summary_row)
        .map_err(to_storage_error)?;
    rows.collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage("Local session storage failed", error.to_string())
}
