use std::fs;
use std::path::Path;

use rusqlite::Connection;

use crate::error::AppError;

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
        .map_err(to_storage_error)
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage("Local task storage failed", error.to_string())
}
