// SQLite persistence for the agent chat harness.
//
// Mirrors the `task_store` pattern: free functions taking a
// `database_path: &Path`, parameterized SQL only, and `AppError` for
// failures. Each function opens its own connection via
// `migrations::open_database`, which runs migrations so a fresh app
// data dir works on first call.
//
// Tables (version 6, see `migrations::ensure_chat_history_tables`):
//   chat_sessions(id, title, created_at, updated_at)
//   chat_messages(id, session_id, role, content, sequence, created_at)

use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::AppError;
use crate::storage::migrations::open_database;
use crate::storage::task_store::unique_id;

/// One persisted chat session row, returned to the UI for history lists.
/// Serialized over IPC with camelCase field names, matching the
/// `AppError` convention.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSessionRow {
    pub id: String,
    pub title: String,
    pub created_at: String,
    pub updated_at: String,
}

/// One persisted message row. `sequence` keeps order stable across
/// out-of-order inserts (e.g. user + assistant appended together).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessageRow {
    pub role: String,
    pub content: String,
    pub sequence: i64,
}

/// Create a new chat session row. The id is allocated here (not by the
/// caller) so it is unique across the table; the title is the first
/// user turn's text truncated by the caller (see `chat::service`).
pub fn create_session(database_path: &Path, title: &str) -> Result<ChatSessionRow, AppError> {
    let title = title.trim();
    if title.is_empty() {
        return Err(AppError::validation(
            "Chat session title is required",
            "create_session received an empty title",
        ));
    }

    let connection = open_database(database_path)?;
    let now = utc_timestamp();
    let row = ChatSessionRow {
        id: unique_id("chat"),
        title: title.to_string(),
        created_at: now.clone(),
        updated_at: now,
    };

    connection
        .execute(
            "INSERT INTO chat_sessions (id, title, created_at, updated_at)
             VALUES (?1, ?2, ?3, ?4)",
            params![row.id, row.title, row.created_at, row.updated_at],
        )
        .map_err(to_storage_error)?;

    Ok(row)
}

/// List all chat sessions, newest first (by `updated_at` desc). Matches
/// the `list_tasks` ordering convention so the UI history list shows
/// recently active conversations on top.
pub fn list_sessions(database_path: &Path) -> Result<Vec<ChatSessionRow>, AppError> {
    let connection = open_database(database_path)?;

    let mut statement = connection
        .prepare(
            "SELECT id, title, created_at, updated_at
             FROM chat_sessions
             ORDER BY updated_at DESC, created_at DESC",
        )
        .map_err(to_storage_error)?;

    let rows = statement
        .query_map([], map_session_row)
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;

    Ok(rows)
}

/// Append one message to a session and bump the session's `updated_at`.
/// `sequence` is caller-supplied so a turn (user + assistant) can share
/// a monotonic counter driven by the service layer.
pub fn append_message(
    database_path: &Path,
    session_id: &str,
    role: &str,
    content: &str,
    sequence: i64,
) -> Result<(), AppError> {
    if session_id.trim().is_empty() || role.trim().is_empty() {
        return Err(AppError::validation(
            "Chat message session and role are required",
            "append_message received an empty session id or role",
        ));
    }

    let connection = open_database(database_path)?;
    let exists: Option<String> = connection
        .query_row(
            "SELECT id FROM chat_sessions WHERE id = ?1",
            params![session_id],
            |row| row.get(0),
        )
        .optional()
        .map_err(to_storage_error)?;

    if exists.is_none() {
        return Err(AppError::validation(
            "Chat session was not found",
            "append_message received an unknown session id",
        ));
    }

    let now = utc_timestamp();
    // One transaction: the message insert and the session touch must
    // land together so `updated_at` never drifts ahead of a message.
    let tx = connection
        .unchecked_transaction()
        .map_err(to_storage_error)?;
    tx.execute(
        "INSERT INTO chat_messages (session_id, role, content, sequence, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![session_id, role, content, sequence, now],
    )
    .map_err(to_storage_error)?;
    tx.execute(
        "UPDATE chat_sessions SET updated_at = ?1 WHERE id = ?2",
        params![now, session_id],
    )
    .map_err(to_storage_error)?;
    tx.commit().map_err(to_storage_error)?;

    Ok(())
}

/// List a session's messages in order (sequence ascending). Returns an
/// empty vec for an unknown session id rather than an error, so the UI
/// can render an empty history without special-casing missing rows.
pub fn list_messages(
    database_path: &Path,
    session_id: &str,
) -> Result<Vec<ChatMessageRow>, AppError> {
    if session_id.trim().is_empty() {
        return Err(AppError::validation(
            "Chat session id is required",
            "list_messages received an empty session id",
        ));
    }

    let connection = open_database(database_path)?;
    let mut statement = connection
        .prepare(
            "SELECT role, content, sequence
             FROM chat_messages
             WHERE session_id = ?1
             ORDER BY sequence ASC",
        )
        .map_err(to_storage_error)?;

    let rows = statement
        .query_map(params![session_id], map_message_row)
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;

    Ok(rows)
}

fn map_session_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ChatSessionRow> {
    Ok(ChatSessionRow {
        id: row.get(0)?,
        title: row.get(1)?,
        created_at: row.get(2)?,
        updated_at: row.get(3)?,
    })
}

fn map_message_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ChatMessageRow> {
    Ok(ChatMessageRow {
        role: row.get(0)?,
        content: row.get(1)?,
        sequence: row.get(2)?,
    })
}

fn utc_timestamp() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs().to_string())
        .unwrap_or_else(|_| "0".to_string())
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage("Local chat storage failed", error.to_string())
}
