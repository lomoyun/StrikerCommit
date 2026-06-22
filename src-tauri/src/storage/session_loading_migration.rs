use rusqlite::{params, Connection};

use crate::error::AppError;
use crate::models::{FileChange, SessionTurn};
use crate::storage::session_metrics::SessionMetrics;
use crate::storage::session_turn_store::replace_turn_rows;

pub fn ensure_review_session_loading_indexes(connection: &Connection) -> Result<(), AppError> {
    let columns = table_columns(connection, "review_sessions")?;
    let needs_backfill = !columns.iter().any(|name| name == "file_count")
        || !columns.iter().any(|name| name == "additions")
        || !columns.iter().any(|name| name == "deletions")
        || !columns.iter().any(|name| name == "turn_count")
        || !turn_table_is_scoped(connection)?;

    add_column_if_missing(
        connection,
        &columns,
        "file_count",
        "INTEGER NOT NULL DEFAULT 0",
    )?;
    add_column_if_missing(
        connection,
        &columns,
        "additions",
        "INTEGER NOT NULL DEFAULT 0",
    )?;
    add_column_if_missing(
        connection,
        &columns,
        "deletions",
        "INTEGER NOT NULL DEFAULT 0",
    )?;
    add_column_if_missing(
        connection,
        &columns,
        "turn_count",
        "INTEGER NOT NULL DEFAULT 0",
    )?;
    ensure_review_session_turns_table(connection)?;

    if needs_backfill {
        backfill_review_session_loading_indexes(connection)?;
    } else {
        backfill_missing_turn_rows(connection)?;
    }

    Ok(())
}

fn ensure_review_session_turns_table(connection: &Connection) -> Result<(), AppError> {
    if table_exists(connection, "review_session_turns")? && !turn_table_is_scoped(connection)? {
        connection
            .execute("DROP TABLE review_session_turns", [])
            .map_err(to_storage_error)?;
    }

    connection
        .execute_batch(
            "
            CREATE TABLE IF NOT EXISTS review_session_turns (
                id TEXT NOT NULL,
                review_session_id TEXT NOT NULL,
                turn_index INTEGER NOT NULL,
                user_message_summary TEXT NOT NULL,
                assistant_message_summary TEXT NOT NULL,
                started_at TEXT NOT NULL,
                ended_at TEXT,
                status TEXT NOT NULL,
                command_count INTEGER NOT NULL,
                file_count INTEGER NOT NULL,
                additions INTEGER NOT NULL,
                deletions INTEGER NOT NULL,
                files_json TEXT NOT NULL,
                commands_json TEXT NOT NULL,
                analysis_json TEXT NOT NULL,
                turn_json TEXT NOT NULL,
                event_counts_json TEXT NOT NULL DEFAULT '{}',
                PRIMARY KEY (review_session_id, id),
                UNIQUE(review_session_id, turn_index),
                FOREIGN KEY (review_session_id) REFERENCES review_sessions(id)
            );
            CREATE INDEX IF NOT EXISTS idx_review_session_turns_session
                ON review_session_turns(review_session_id, turn_index);
            ",
        )
        .map_err(to_storage_error)
        .and_then(|_| ensure_turn_event_counts_column(connection))
}

fn ensure_turn_event_counts_column(connection: &Connection) -> Result<(), AppError> {
    let columns = table_columns(connection, "review_session_turns")?;
    if columns.iter().any(|name| name == "event_counts_json") {
        return Ok(());
    }

    connection
        .execute(
            "ALTER TABLE review_session_turns ADD COLUMN event_counts_json TEXT NOT NULL DEFAULT '{}'",
            [],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

fn backfill_review_session_loading_indexes(connection: &Connection) -> Result<(), AppError> {
    let mut statement = connection
        .prepare(
            "SELECT r.id, s.changed_files_json, r.turns_json
         FROM review_sessions r
         JOIN git_snapshots s ON s.id = r.current_snapshot_id",
        )
        .map_err(to_storage_error)?;
    let rows = statement
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
            ))
        })
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;

    for (id, changes_json, turns_json) in rows {
        let changes = parse_json::<Vec<FileChange>>(&changes_json)?;
        let turns = parse_json::<Vec<SessionTurn>>(&turns_json)?;
        let metrics = SessionMetrics::from_changes_and_turns(&changes, &turns);
        connection
            .execute(
                "UPDATE review_sessions
             SET file_count = ?1, additions = ?2, deletions = ?3, turn_count = ?4
             WHERE id = ?5",
                params![
                    metrics.file_count,
                    metrics.additions,
                    metrics.deletions,
                    metrics.turn_count,
                    id
                ],
            )
            .map_err(to_storage_error)?;
        replace_turn_rows(connection, &id, &turns)?;
    }

    Ok(())
}

fn backfill_missing_turn_rows(connection: &Connection) -> Result<(), AppError> {
    let missing = connection
        .prepare(
            "SELECT r.id, r.turns_json
         FROM review_sessions r
         LEFT JOIN review_session_turns t ON t.review_session_id = r.id
         WHERE r.turn_count > 0
         GROUP BY r.id
         HAVING COUNT(t.id) = 0",
        )
        .map_err(to_storage_error)?
        .query_map([], |row| {
            Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?))
        })
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;

    for (id, turns_json) in missing {
        let turns = parse_json::<Vec<SessionTurn>>(&turns_json)?;
        replace_turn_rows(connection, &id, &turns)?;
    }

    Ok(())
}

fn add_column_if_missing(
    connection: &Connection,
    columns: &[String],
    column: &str,
    definition: &str,
) -> Result<(), AppError> {
    if columns.iter().any(|name| name == column) {
        return Ok(());
    }

    connection
        .execute(
            &format!("ALTER TABLE review_sessions ADD COLUMN {column} {definition}"),
            [],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

fn table_columns(connection: &Connection, table: &str) -> Result<Vec<String>, AppError> {
    connection
        .prepare(&format!("PRAGMA table_info({table})"))
        .map_err(to_storage_error)?
        .query_map([], |row| row.get::<_, String>(1))
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)
}

fn table_exists(connection: &Connection, table: &str) -> Result<bool, AppError> {
    connection
        .query_row(
            "SELECT EXISTS(
             SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?1
         )",
            params![table],
            |row| row.get::<_, i64>(0),
        )
        .map(|value| value != 0)
        .map_err(to_storage_error)
}

fn turn_table_is_scoped(connection: &Connection) -> Result<bool, AppError> {
    if !table_exists(connection, "review_session_turns")? {
        return Ok(false);
    }

    let columns = connection
        .prepare("PRAGMA table_info(review_session_turns)")
        .map_err(to_storage_error)?
        .query_map([], |row| {
            Ok((row.get::<_, String>(1)?, row.get::<_, u32>(5)?))
        })
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;

    Ok(columns
        .iter()
        .any(|(name, pk)| name == "review_session_id" && *pk == 1)
        && columns.iter().any(|(name, pk)| name == "id" && *pk == 2))
}

fn parse_json<T: serde::de::DeserializeOwned>(value: &str) -> Result<T, AppError> {
    serde_json::from_str(value).map_err(to_storage_error)
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage("Local task storage failed", error.to_string())
}
