use std::path::Path;
use rusqlite::{params, Connection, OptionalExtension};
use crate::{error::AppError, storage::{migrations::open_database, task_store::unique_id}};
use super::models::{LinkInput, LinkKind, TaskLink};

pub fn migrate(connection: &Connection) -> Result<(), AppError> {
    connection.execute_batch("CREATE TABLE IF NOT EXISTS tll_task_links (
        id TEXT PRIMARY KEY, repository_path TEXT NOT NULL, task_id TEXT NOT NULL,
        kind TEXT NOT NULL CHECK(kind IN ('reviewSession','conversation')), target_id TEXT NOT NULL,
        turn_id TEXT NOT NULL DEFAULT '', file_path TEXT NOT NULL DEFAULT '',
        task_revision TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL,
        UNIQUE(repository_path,task_id,kind,target_id,turn_id,file_path));
        INSERT OR IGNORE INTO schema_migrations(version) VALUES(9);").map_err(storage)
}

pub fn normalize(path: &str) -> String {
    let path = path.trim_start_matches("\\\\?\\").replace('\\', "/").trim_end_matches('/').to_string();
    if cfg!(windows) { path.to_lowercase() } else { path }
}

pub fn list(database: &Path, repository: &str, task: &str) -> Result<Vec<TaskLink>, AppError> {
    let connection = open_database(database)?;
    let mut statement = connection.prepare("SELECT id,repository_path,task_id,kind,target_id,turn_id,file_path,task_revision,reason,created_at
        FROM tll_task_links WHERE repository_path=?1 AND task_id=?2 ORDER BY created_at,id").map_err(storage)?;
    let rows = statement.query_map(params![normalize(repository), task], |row| {
        let kind: String = row.get(3)?;
        let turn: String = row.get(5)?;
        let file: String = row.get(6)?;
        Ok(TaskLink { id: row.get(0)?, repository_path: row.get(1)?, task_id: row.get(2)?,
            kind: if kind == "conversation" { LinkKind::Conversation } else { LinkKind::ReviewSession },
            target_id: row.get(4)?, turn_id: (!turn.is_empty()).then_some(turn), file_path: (!file.is_empty()).then_some(file),
            task_revision: row.get(7)?, reason: row.get(8)?, created_at: row.get(9)? })
    }).map_err(storage)?;
    rows.collect::<Result<Vec<_>, _>>().map_err(storage)
}

pub fn save(database: &Path, input: LinkInput) -> Result<Vec<TaskLink>, AppError> {
    let connection = open_database(database)?;
    validate(&connection, &input)?;
    let kind = match input.kind { LinkKind::Conversation => "conversation", LinkKind::ReviewSession => "reviewSession" };
    connection.execute("INSERT INTO tll_task_links(id,repository_path,task_id,kind,target_id,turn_id,file_path,task_revision,reason,created_at)
        VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9,strftime('%Y-%m-%dT%H:%M:%fZ','now'))
        ON CONFLICT(repository_path,task_id,kind,target_id,turn_id,file_path) DO UPDATE SET task_revision=excluded.task_revision,reason=excluded.reason",
        params![unique_id("tll-link"), normalize(&input.repository_path), input.task_id, kind, input.target_id,
            input.turn_id.as_deref().unwrap_or(""), input.file_path.as_deref().unwrap_or(""), input.task_revision, input.reason]).map_err(storage)?;
    list(database, &input.repository_path, &input.task_id)
}

pub fn remove(database: &Path, repository: &str, id: &str) -> Result<(), AppError> {
    open_database(database)?.execute("DELETE FROM tll_task_links WHERE id=?1 AND repository_path=?2", params![id, normalize(repository)]).map_err(storage)?;
    Ok(())
}

fn validate(connection: &Connection, input: &LinkInput) -> Result<(), AppError> {
    if input.task_id.trim().is_empty() || input.reason.trim().is_empty() || input.task_revision.len() != 64 {
        return Err(AppError::validation("Task, revision and assignment reason are required", "invalid TLL link"));
    }
    let query = match input.kind {
        LinkKind::Conversation => "SELECT repository_path FROM agent_conversations WHERE id=?1",
        LinkKind::ReviewSession => "SELECT a.repository_path FROM review_sessions r JOIN agent_sessions a ON a.id=r.agent_session_id WHERE r.id=?1",
    };
    let target: Option<String> = connection.query_row(query, [&input.target_id], |row| row.get(0)).optional().map_err(storage)?;
    if target.as_deref().map(normalize) != Some(normalize(&input.repository_path)) {
        return Err(AppError::validation("Evidence must belong to the selected repository", "link target missing or cross-repository"));
    }
    validate_scope(connection, input)
}

fn validate_scope(connection: &Connection, input: &LinkInput) -> Result<(), AppError> {
    if input.kind == LinkKind::Conversation && (input.turn_id.is_some() || input.file_path.is_some()) {
        return Err(AppError::validation("Conversation links cannot specify review files or turns", "invalid link scope"));
    }
    if let Some(turn) = &input.turn_id {
        let exists: bool = connection.query_row("SELECT EXISTS(SELECT 1 FROM review_session_turns WHERE review_session_id=?1 AND id=?2)", params![input.target_id, turn], |r| r.get(0)).map_err(storage)?;
        if !exists { return Err(AppError::validation("Turn is not part of this review", "invalid scoped turn")); }
    }
    if let Some(file) = &input.file_path {
        if file.contains('\\') || file.split('/').any(|p| p.is_empty() || p == ".." || p == "." || p.contains(':')) {
            return Err(AppError::validation("Use a repository-relative file path", "unsafe linked file"));
        }
        let exists: bool = connection.query_row("SELECT EXISTS(SELECT 1 FROM review_file_decisions WHERE review_session_id=?1 AND path=?2)", params![input.target_id, file], |r| r.get(0)).map_err(storage)?;
        if !exists { return Err(AppError::validation("File is not part of this review", "invalid scoped file")); }
        if let Some(turn) = &input.turn_id {
            let files: String = connection.query_row("SELECT files_json FROM review_session_turns WHERE review_session_id=?1 AND id=?2", params![input.target_id, turn], |r| r.get(0)).map_err(storage)?;
            let files: Vec<serde_json::Value> = serde_json::from_str(&files).map_err(storage)?;
            if !files.iter().any(|entry| entry["path"].as_str() == Some(file.as_str())) {
                return Err(AppError::validation("File is not part of the assigned turn", "invalid turn/file intersection"));
            }
        }
    }
    Ok(())
}

fn storage(error: impl std::error::Error) -> AppError { AppError::storage("Task associations could not be saved or loaded", error.to_string()) }
