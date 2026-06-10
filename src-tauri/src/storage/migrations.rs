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
            ",
        )
        .map_err(to_storage_error)
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage("Local task storage failed", error.to_string())
}
