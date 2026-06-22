use std::path::Path;

use rusqlite::{params, Connection};

use crate::error::AppError;
use crate::models::{SessionTurn, TurnEventCounts, TurnFileChange};
use crate::storage::migrations::open_database;

pub fn list_review_session_turns(
    database_path: &Path,
    review_session_id: String,
) -> Result<Vec<SessionTurn>, AppError> {
    let connection = open_database(database_path)?;
    list_light_turns(&connection, &review_session_id)
}

pub fn get_review_session_turn(
    database_path: &Path,
    review_session_id: String,
    turn_id: String,
) -> Result<SessionTurn, AppError> {
    let connection = open_database(database_path)?;
    get_turn(&connection, &review_session_id, &turn_id)
}

pub fn replace_turn_rows(
    connection: &Connection,
    review_session_id: &str,
    turns: &[SessionTurn],
) -> Result<(), AppError> {
    connection
        .execute(
            "DELETE FROM review_session_turns WHERE review_session_id = ?1",
            params![review_session_id],
        )
        .map_err(to_storage_error)?;

    for turn in turns {
        insert_turn_row(connection, review_session_id, turn)?;
    }

    Ok(())
}

pub fn list_light_turns(
    connection: &Connection,
    review_session_id: &str,
) -> Result<Vec<SessionTurn>, AppError> {
    let mut statement = connection
        .prepare(
            "SELECT id, review_session_id, turn_index, user_message_summary,
                assistant_message_summary, started_at, ended_at, status, commands_json,
                files_json, analysis_json, event_counts_json
         FROM review_session_turns
         WHERE review_session_id = ?1
         ORDER BY turn_index ASC",
        )
        .map_err(to_storage_error)?;

    let rows = statement
        .query_map(params![review_session_id], map_light_turn)
        .map_err(to_storage_error)?;

    rows.collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)
}

pub fn get_turn(
    connection: &Connection,
    review_session_id: &str,
    turn_id: &str,
) -> Result<SessionTurn, AppError> {
    connection
        .query_row(
            "SELECT turn_json FROM review_session_turns
         WHERE review_session_id = ?1 AND id = ?2",
            params![review_session_id, turn_id],
            |row| {
                let value: String = row.get(0)?;
                serde_json::from_str(&value)
                    .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))
            },
        )
        .map_err(to_storage_error)
}

fn insert_turn_row(
    connection: &Connection,
    review_session_id: &str,
    turn: &SessionTurn,
) -> Result<(), AppError> {
    let files_json =
        serde_json::to_string(&light_files(&turn.changed_files)).map_err(to_storage_error)?;
    let commands_json = serde_json::to_string(&turn.commands).map_err(to_storage_error)?;
    let analysis_json = serde_json::to_string(&turn.analysis_snapshot).map_err(to_storage_error)?;
    let event_counts_json = serde_json::to_string(&TurnEventCounts::from_events(&turn.events))
        .map_err(to_storage_error)?;
    let turn_json = serde_json::to_string(turn).map_err(to_storage_error)?;

    connection
        .execute(
            "INSERT INTO review_session_turns
         (id, review_session_id, turn_index, user_message_summary, assistant_message_summary,
          started_at, ended_at, status, command_count, file_count, additions, deletions,
          files_json, commands_json, analysis_json, turn_json, event_counts_json)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17)",
            params![
                &turn.id,
                review_session_id,
                turn.index,
                &turn.user_message_summary,
                &turn.assistant_message_summary,
                &turn.started_at,
                &turn.ended_at,
                &turn.status,
                turn.commands.len() as u32,
                turn.changed_files.len() as u32,
                turn.changed_files
                    .iter()
                    .map(|file| file.additions)
                    .sum::<u32>(),
                turn.changed_files
                    .iter()
                    .map(|file| file.deletions)
                    .sum::<u32>(),
                files_json,
                commands_json,
                analysis_json,
                turn_json,
                event_counts_json
            ],
        )
        .map_err(to_storage_error)?;

    Ok(())
}

fn map_light_turn(row: &rusqlite::Row<'_>) -> rusqlite::Result<SessionTurn> {
    let commands_json: String = row.get(8)?;
    let files_json: String = row.get(9)?;
    let analysis_json: String = row.get(10)?;
    let event_counts_json: String = row.get(11)?;

    Ok(SessionTurn {
        id: row.get(0)?,
        session_id: row.get(1)?,
        index: row.get(2)?,
        user_message_summary: row.get(3)?,
        assistant_message_summary: row.get(4)?,
        started_at: row.get(5)?,
        ended_at: row.get(6)?,
        status: row.get(7)?,
        commands: serde_json::from_str(&commands_json)
            .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?,
        changed_files: serde_json::from_str(&files_json)
            .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?,
        transcript: Vec::new(),
        events: Vec::new(),
        analysis_snapshot: serde_json::from_str(&analysis_json)
            .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?,
        event_counts: serde_json::from_str(&event_counts_json)
            .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?,
    })
}

fn light_files(files: &[TurnFileChange]) -> Vec<TurnFileChange> {
    files
        .iter()
        .map(|file| TurnFileChange {
            path: file.path.clone(),
            status: file.status.clone(),
            additions: file.additions,
            deletions: file.deletions,
            reason: file.reason.clone(),
            diff_snapshot: None,
        })
        .collect()
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage("Local session storage failed", error.to_string())
}
