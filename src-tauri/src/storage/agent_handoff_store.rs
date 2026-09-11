use std::path::Path;

use rusqlite::{params, OptionalExtension};

use crate::error::AppError;
use crate::models::{AgentHandoff, AgentHandoffStatus, ProposeAgentHandoffInput};
use crate::storage::agent_conversation_rows::get_conversation_row;
use crate::storage::agent_execution_rows::{
    get_handoff_row, handoff_status_to_str, insert_handoff, map_handoff,
};
use crate::storage::agent_execution_transitions::{require_change, validate_handoff_transition};
use crate::storage::agent_registry_store::get_binding;
use crate::storage::agent_values::{to_storage_error, utc_timestamp};
use crate::storage::migrations::open_database;
use crate::storage::task_store::unique_id;

pub fn propose_handoff(
    database_path: &Path,
    input: ProposeAgentHandoffInput,
) -> Result<AgentHandoff, AppError> {
    if input.task.trim().is_empty() {
        return Err(AppError::validation(
            "Handoff task is required",
            "propose_agent_handoff received empty task",
        ));
    }
    let connection = open_database(database_path)?;
    let source = get_conversation_row(&connection, &input.source_conversation_id)?;
    let target = get_binding(database_path, &input.target_binding_id)?;
    if source.repository_path != target.repository_path {
        return Err(AppError::validation(
            "Handoff target must belong to the same repository",
            "handoff repository mismatch",
        ));
    }
    let now = utc_timestamp();
    let handoff = AgentHandoff {
        id: unique_id("agent-handoff"),
        source_conversation_id: source.id,
        target_binding_id: target.id,
        target_conversation_id: None,
        run_id: None,
        task: input.task.trim().to_string(),
        context_references: input.context_references,
        status: AgentHandoffStatus::Proposed,
        result_summary: None,
        artifact_references: Vec::new(),
        created_at: now.clone(),
        updated_at: now,
    };
    insert_handoff(&connection, &handoff)?;
    Ok(handoff)
}

pub fn transition_handoff(
    database_path: &Path,
    handoff_id: &str,
    status: AgentHandoffStatus,
) -> Result<AgentHandoff, AppError> {
    let connection = open_database(database_path)?;
    let current = get_handoff_row(&connection, handoff_id)?;
    validate_handoff_transition(&current.status, &status)?;
    connection
        .execute(
            "UPDATE agent_handoffs SET status=?1,updated_at=?2 WHERE id=?3",
            params![handoff_status_to_str(&status), utc_timestamp(), handoff_id],
        )
        .map_err(to_storage_error)?;
    get_handoff_row(&connection, handoff_id)
}

pub fn get_handoff(database_path: &Path, handoff_id: &str) -> Result<AgentHandoff, AppError> {
    get_handoff_row(&open_database(database_path)?, handoff_id)
}

pub fn attach_handoff_run(
    database_path: &Path,
    handoff_id: &str,
    conversation_id: &str,
    run_id: &str,
) -> Result<AgentHandoff, AppError> {
    let connection = open_database(database_path)?;
    let changed = connection
        .execute(
            "UPDATE agent_handoffs SET target_conversation_id=?1,run_id=?2,
             status='running',updated_at=?3 WHERE id=?4 AND status='confirmed'",
            params![conversation_id, run_id, utc_timestamp(), handoff_id],
        )
        .map_err(to_storage_error)?;
    require_change(changed, "Confirmed Agent handoff was not found")?;
    get_handoff_row(&connection, handoff_id)
}

pub fn finish_handoff_for_run(
    database_path: &Path,
    run_id: &str,
    status: AgentHandoffStatus,
    summary: Option<&str>,
) -> Result<Option<AgentHandoff>, AppError> {
    validate_terminal_status(&status)?;
    let connection = open_database(database_path)?;
    let handoff_id = connection
        .query_row(
            "SELECT id FROM agent_handoffs WHERE run_id=?1 AND status='running'",
            params![run_id],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .map_err(to_storage_error)?;
    let Some(handoff_id) = handoff_id else {
        return Ok(None);
    };
    connection
        .execute(
            "UPDATE agent_handoffs SET status=?1,result_summary=?2,updated_at=?3 WHERE id=?4",
            params![
                handoff_status_to_str(&status),
                summary,
                utc_timestamp(),
                handoff_id
            ],
        )
        .map_err(to_storage_error)?;
    get_handoff_row(&connection, &handoff_id).map(Some)
}

pub fn list_handoffs(
    database_path: &Path,
    conversation_id: &str,
) -> Result<Vec<AgentHandoff>, AppError> {
    let connection = open_database(database_path)?;
    let mut statement = connection
        .prepare(
            "SELECT id,source_conversation_id,target_binding_id,target_conversation_id,run_id,
             task,context_references_json,status,result_summary,artifact_references_json,
             created_at,updated_at FROM agent_handoffs
             WHERE source_conversation_id=?1 ORDER BY updated_at DESC",
        )
        .map_err(to_storage_error)?;
    let rows = statement
        .query_map(params![conversation_id], map_handoff)
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;
    Ok(rows)
}

fn validate_terminal_status(status: &AgentHandoffStatus) -> Result<(), AppError> {
    if matches!(
        status,
        AgentHandoffStatus::Completed | AgentHandoffStatus::Failed | AgentHandoffStatus::Canceled
    ) {
        return Ok(());
    }
    Err(AppError::validation(
        "Handoff result status is invalid",
        "finish_handoff_for_run received a non-terminal status",
    ))
}
