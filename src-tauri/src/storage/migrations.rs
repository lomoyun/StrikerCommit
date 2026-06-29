use std::fs;
use std::path::Path;

use rusqlite::Connection;

use crate::error::AppError;
use crate::storage::session_loading_migration::ensure_review_session_loading_indexes;

#[cfg(test)]
pub fn initialize_database(database_path: &Path) -> Result<(), AppError> {
    let connection = open_database(database_path)?;
    migrate(&connection)
}

pub fn open_database(database_path: &Path) -> Result<Connection, AppError> {
    if let Some(parent) = database_path.parent() {
        fs::create_dir_all(parent).map_err(to_storage_error)?;
    }

    let connection = Connection::open(database_path).map_err(to_storage_error)?;
    migrate(&connection)?;

    Ok(connection)
}

fn migrate(connection: &Connection) -> Result<(), AppError> {
    connection
        .execute_batch(
            "
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY
            );
            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('active', 'archived')),
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                archived_at TEXT
            );
            CREATE TABLE IF NOT EXISTS task_snapshots (
                id TEXT PRIMARY KEY,
                task_id TEXT NOT NULL,
                repository_path TEXT NOT NULL,
                branch TEXT NOT NULL,
                prompt TEXT,
                summary TEXT,
                change_stats TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (task_id) REFERENCES tasks(id)
            );
            INSERT OR IGNORE INTO schema_migrations (version) VALUES (1);
            CREATE TABLE IF NOT EXISTS agent_sessions (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                prompt TEXT,
                agent_name TEXT NOT NULL,
                agent_source TEXT NOT NULL,
                repository_path TEXT NOT NULL,
                branch_at_start TEXT NOT NULL,
                base_commit TEXT NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed', 'interrupted')),
                started_at TEXT NOT NULL,
                ended_at TEXT
            );
            CREATE TABLE IF NOT EXISTS git_snapshots (
                id TEXT PRIMARY KEY,
                agent_session_id TEXT NOT NULL,
                repository_path TEXT NOT NULL,
                branch TEXT NOT NULL,
                head_commit TEXT NOT NULL,
                is_dirty INTEGER NOT NULL,
                changed_files_json TEXT NOT NULL,
                captured_at TEXT NOT NULL,
                purpose TEXT NOT NULL CHECK (purpose IN ('before', 'current')),
                FOREIGN KEY (agent_session_id) REFERENCES agent_sessions(id)
            );
            CREATE TABLE IF NOT EXISTS review_sessions (
                id TEXT PRIMARY KEY,
                agent_session_id TEXT NOT NULL,
                before_snapshot_id TEXT NOT NULL,
                current_snapshot_id TEXT NOT NULL,
                status TEXT NOT NULL CHECK (status IN ('reviewing', 'cleanup_needed', 'ready_to_commit', 'committed')),
                risk_assessment_json TEXT NOT NULL,
                commit_plan_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (agent_session_id) REFERENCES agent_sessions(id),
                FOREIGN KEY (before_snapshot_id) REFERENCES git_snapshots(id),
                FOREIGN KEY (current_snapshot_id) REFERENCES git_snapshots(id)
            );
            CREATE TABLE IF NOT EXISTS review_file_decisions (
                review_session_id TEXT NOT NULL,
                path TEXT NOT NULL,
                status TEXT NOT NULL,
                group_name TEXT NOT NULL,
                role TEXT NOT NULL,
                decision TEXT NOT NULL CHECK (decision IN ('pending', 'keep', 'stage_candidate', 'ignore', 'delete_candidate', 'exclude_from_commit')),
                reason TEXT,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (review_session_id, path),
                FOREIGN KEY (review_session_id) REFERENCES review_sessions(id)
            );
            INSERT OR IGNORE INTO schema_migrations (version) VALUES (2);
            ",
        )
        .map_err(to_storage_error)?;

    ensure_review_session_turns(connection)?;
    connection
        .execute(
            "INSERT OR IGNORE INTO schema_migrations (version) VALUES (3)",
            [],
        )
        .map_err(to_storage_error)?;
    ensure_review_session_loading_indexes(connection)?;
    connection
        .execute(
            "INSERT OR IGNORE INTO schema_migrations (version) VALUES (4)",
            [],
        )
        .map_err(to_storage_error)?;
    connection
        .execute(
            "INSERT OR IGNORE INTO schema_migrations (version) VALUES (5)",
            [],
        )
        .map_err(to_storage_error)?;
    ensure_chat_history_tables(connection)?;
    connection
        .execute(
            "INSERT OR IGNORE INTO schema_migrations (version) VALUES (6)",
            [],
        )
        .map_err(to_storage_error)?;

    Ok(())
}

/// version 6: agent chat history. `chat_sessions` holds one row per
/// conversation; `chat_messages` holds ordered turns. `sequence` keeps
/// message order stable even when rows are inserted out of order.
fn ensure_chat_history_tables(connection: &Connection) -> Result<(), AppError> {
    connection
        .execute_batch(
            "
            CREATE TABLE IF NOT EXISTS chat_sessions (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS chat_messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                session_id TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                sequence INTEGER NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (session_id) REFERENCES chat_sessions(id)
            );
            CREATE INDEX IF NOT EXISTS idx_chat_messages_session
                ON chat_messages(session_id, sequence);
            ",
        )
        .map_err(to_storage_error)?;
    Ok(())
}

fn ensure_review_session_turns(connection: &Connection) -> Result<(), AppError> {
    let has_column = connection
        .prepare("PRAGMA table_info(review_sessions)")
        .map_err(to_storage_error)?
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?
        .iter()
        .any(|name| name == "turns_json");

    if !has_column {
        connection
            .execute(
                "ALTER TABLE review_sessions ADD COLUMN turns_json TEXT NOT NULL DEFAULT '[]'",
                [],
            )
            .map_err(to_storage_error)?;
    }

    Ok(())
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage("Local task storage failed", error.to_string())
}
