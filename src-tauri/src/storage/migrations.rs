use std::{fs, path::Path};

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
    crate::tll::links::migrate(&connection)?;
    crate::dsh::store::migrate(&connection)?;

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
    ensure_agent_workspace_tables(connection)?;
    connection
        .execute(
            "INSERT OR IGNORE INTO schema_migrations (version) VALUES (7)",
            [],
        )
        .map_err(to_storage_error)?;
    ensure_branch_cycle_workspace_table(connection)?;
    connection
        .execute(
            "INSERT OR IGNORE INTO schema_migrations (version) VALUES (8)",
            [],
        )
        .map_err(to_storage_error)?;

    Ok(())
}

fn ensure_branch_cycle_workspace_table(connection: &Connection) -> Result<(), AppError> {
    connection
        .execute_batch(
            "
            CREATE TABLE IF NOT EXISTS branch_cycle_workspace_state (
                repository_path TEXT NOT NULL,
                branch_name TEXT NOT NULL,
                cycle_base_commit TEXT NOT NULL,
                source_head_commit TEXT NOT NULL,
                state_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                PRIMARY KEY (repository_path, branch_name, cycle_base_commit)
            );
            CREATE INDEX IF NOT EXISTS idx_branch_cycle_workspace_latest
                ON branch_cycle_workspace_state(repository_path, branch_name, updated_at DESC);
            ",
        )
        .map_err(to_storage_error)
}

fn ensure_agent_workspace_tables(connection: &Connection) -> Result<(), AppError> {
    ensure_agent_registry_tables(connection)?;
    ensure_agent_conversation_tables(connection)?;
    ensure_agent_execution_tables(connection)
}

fn ensure_agent_registry_tables(connection: &Connection) -> Result<(), AppError> {
    connection
        .execute_batch(
            "
            CREATE TABLE IF NOT EXISTS agent_templates (
                id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL,
                adapter_kind TEXT NOT NULL, protocol_version TEXT NOT NULL,
                executable TEXT NOT NULL, arguments_json TEXT NOT NULL,
                capabilities_json TEXT NOT NULL, default_model TEXT,
                is_system INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS project_agent_bindings (
                id TEXT PRIMARY KEY, template_id TEXT NOT NULL,
                repository_path TEXT NOT NULL, display_name TEXT NOT NULL,
                working_directory TEXT NOT NULL, argument_overrides_json TEXT NOT NULL,
                environment_secret_refs_json TEXT NOT NULL, permissions_json TEXT NOT NULL,
                enabled INTEGER NOT NULL, restart_policy TEXT NOT NULL,
                created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
                UNIQUE(template_id, repository_path),
                FOREIGN KEY (template_id) REFERENCES agent_templates(id)
            );
            CREATE INDEX IF NOT EXISTS idx_agent_bindings_repository
                ON project_agent_bindings(repository_path, updated_at DESC);
            ",
        )
        .map_err(to_storage_error)
}

fn ensure_agent_conversation_tables(connection: &Connection) -> Result<(), AppError> {
    connection
        .execute_batch(
            "
            CREATE TABLE IF NOT EXISTS agent_conversations (
                id TEXT PRIMARY KEY, repository_path TEXT NOT NULL,
                binding_id TEXT NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL,
                status TEXT NOT NULL, parent_conversation_id TEXT,
                created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
                FOREIGN KEY (binding_id) REFERENCES project_agent_bindings(id)
            );
            CREATE TABLE IF NOT EXISTS agent_messages (
                id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL,
                role TEXT NOT NULL, kind TEXT NOT NULL, content TEXT NOT NULL,
                sequence INTEGER NOT NULL, run_id TEXT, handoff_id TEXT,
                created_at TEXT NOT NULL,
                UNIQUE(conversation_id, sequence),
                FOREIGN KEY (conversation_id) REFERENCES agent_conversations(id)
            );
            CREATE INDEX IF NOT EXISTS idx_agent_conversations_repository
                ON agent_conversations(repository_path, updated_at DESC);
            CREATE INDEX IF NOT EXISTS idx_agent_messages_conversation
                ON agent_messages(conversation_id, sequence);
            ",
        )
        .map_err(to_storage_error)
}

fn ensure_agent_execution_tables(connection: &Connection) -> Result<(), AppError> {
    connection
        .execute_batch(
            "
            CREATE TABLE IF NOT EXISTS agent_processes (
                id TEXT PRIMARY KEY, binding_id TEXT NOT NULL, pid INTEGER,
                status TEXT NOT NULL, protocol_version TEXT, started_at TEXT NOT NULL,
                ended_at TEXT, exit_code INTEGER, stop_reason TEXT, last_heartbeat_at TEXT,
                FOREIGN KEY (binding_id) REFERENCES project_agent_bindings(id)
            );
            CREATE TABLE IF NOT EXISTS agent_runs (
                id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL, binding_id TEXT NOT NULL,
                process_id TEXT, status TEXT NOT NULL, input TEXT NOT NULL,
                limits_json TEXT NOT NULL, result_summary TEXT, stop_reason TEXT,
                started_at TEXT NOT NULL, ended_at TEXT,
                FOREIGN KEY (conversation_id) REFERENCES agent_conversations(id)
            );
            CREATE TABLE IF NOT EXISTS agent_handoffs (
                id TEXT PRIMARY KEY, source_conversation_id TEXT NOT NULL,
                target_binding_id TEXT NOT NULL, target_conversation_id TEXT, run_id TEXT,
                task TEXT NOT NULL, context_references_json TEXT NOT NULL,
                status TEXT NOT NULL, result_summary TEXT,
                artifact_references_json TEXT NOT NULL,
                created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
                FOREIGN KEY (source_conversation_id) REFERENCES agent_conversations(id)
            );
            CREATE INDEX IF NOT EXISTS idx_agent_processes_binding
                ON agent_processes(binding_id, started_at DESC);
            CREATE INDEX IF NOT EXISTS idx_agent_runs_conversation
                ON agent_runs(conversation_id, started_at DESC);
            CREATE INDEX IF NOT EXISTS idx_agent_handoffs_source
                ON agent_handoffs(source_conversation_id, updated_at DESC);
            ",
        )
        .map_err(to_storage_error)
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
