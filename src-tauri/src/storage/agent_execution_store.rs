use std::path::Path;

use rusqlite::{params, OptionalExtension};

use crate::error::AppError;
use crate::models::{AgentProcess, AgentProcessStatus, AgentRun, AgentRunLimits, AgentRunStatus};
use crate::storage::agent_conversation_rows::get_conversation_row;
use crate::storage::agent_execution_rows::{
    get_process_row, get_run_row, insert_process, insert_run, map_process, map_run,
    process_status_to_str, run_status_to_str,
};
use crate::storage::agent_execution_transitions::{
    is_terminal_run, require_change, validate_run_transition,
};
use crate::storage::agent_registry_store::get_binding;
use crate::storage::agent_values::{to_storage_error, utc_timestamp};
use crate::storage::migrations::open_database;
use crate::storage::task_store::unique_id;

pub fn create_process(
    database_path: &Path,
    binding_id: &str,
    pid: Option<u32>,
) -> Result<AgentProcess, AppError> {
    get_binding(database_path, binding_id)?;
    if let Some(active) = find_active_process(database_path, binding_id)? {
        return Ok(active);
    }
    let process = AgentProcess {
        id: unique_id("agent-process"),
        binding_id: binding_id.to_string(),
        pid,
        status: AgentProcessStatus::Starting,
        protocol_version: None,
        started_at: utc_timestamp(),
        ended_at: None,
        exit_code: None,
        stop_reason: None,
        last_heartbeat_at: None,
    };
    insert_process(&open_database(database_path)?, &process)?;
    Ok(process)
}

pub fn find_active_process(
    database_path: &Path,
    binding_id: &str,
) -> Result<Option<AgentProcess>, AppError> {
    let connection = open_database(database_path)?;
    connection
        .query_row(
            "SELECT id,binding_id,pid,status,protocol_version,started_at,ended_at,exit_code,
             stop_reason,last_heartbeat_at FROM agent_processes
             WHERE binding_id=?1 AND status IN ('starting','idle','running','waiting')
             ORDER BY started_at DESC LIMIT 1",
            params![binding_id],
            map_process,
        )
        .optional()
        .map_err(to_storage_error)
}

pub fn update_process_status(
    database_path: &Path,
    process_id: &str,
    status: AgentProcessStatus,
    reason: Option<&str>,
) -> Result<AgentProcess, AppError> {
    let terminal = matches!(
        status,
        AgentProcessStatus::Failed | AgentProcessStatus::Stopped | AgentProcessStatus::Interrupted
    );
    let ended_at = terminal.then(utc_timestamp);
    let connection = open_database(database_path)?;
    let changed = connection
        .execute(
            "UPDATE agent_processes SET status=?1,stop_reason=?2,
             ended_at=COALESCE(?3,ended_at) WHERE id=?4",
            params![process_status_to_str(&status), reason, ended_at, process_id],
        )
        .map_err(to_storage_error)?;
    require_change(changed, "Agent process was not found")?;
    get_process_row(&connection, process_id)
}

pub fn mark_process_ready(
    database_path: &Path,
    process_id: &str,
    protocol_version: &str,
) -> Result<AgentProcess, AppError> {
    let connection = open_database(database_path)?;
    let changed = connection
        .execute(
            "UPDATE agent_processes SET status='idle',protocol_version=?1,
             last_heartbeat_at=?2 WHERE id=?3",
            params![protocol_version, utc_timestamp(), process_id],
        )
        .map_err(to_storage_error)?;
    require_change(changed, "Agent process was not found")?;
    get_process_row(&connection, process_id)
}

pub fn mark_active_processes_interrupted(database_path: &Path) -> Result<usize, AppError> {
    let connection = open_database(database_path)?;
    connection
        .execute(
            "UPDATE agent_processes SET status='interrupted',ended_at=?1,
             stop_reason='application restarted'
             WHERE status IN ('starting','idle','running','waiting')",
            params![utc_timestamp()],
        )
        .map_err(to_storage_error)
}

pub fn create_run(
    database_path: &Path,
    conversation_id: &str,
    input: &str,
    limits: AgentRunLimits,
) -> Result<AgentRun, AppError> {
    if input.trim().is_empty() {
        return Err(AppError::validation(
            "Agent run input is required",
            "create_agent_run received empty input",
        ));
    }
    let connection = open_database(database_path)?;
    let conversation = get_conversation_row(&connection, conversation_id)?;
    let run = AgentRun {
        id: unique_id("agent-run"),
        conversation_id: conversation.id,
        binding_id: conversation.binding_id,
        process_id: None,
        status: AgentRunStatus::Pending,
        input: input.trim().to_string(),
        limits,
        result_summary: None,
        stop_reason: None,
        started_at: utc_timestamp(),
        ended_at: None,
    };
    insert_run(&connection, &run)?;
    Ok(run)
}

pub fn get_run(database_path: &Path, run_id: &str) -> Result<AgentRun, AppError> {
    get_run_row(&open_database(database_path)?, run_id)
}

pub fn update_run_status(
    database_path: &Path,
    run_id: &str,
    status: AgentRunStatus,
    summary: Option<&str>,
) -> Result<AgentRun, AppError> {
    let connection = open_database(database_path)?;
    let current = get_run_row(&connection, run_id)?;
    validate_run_transition(&current.status, &status)?;
    let ended_at = is_terminal_run(&status).then(utc_timestamp);
    connection
        .execute(
            "UPDATE agent_runs SET status=?1,result_summary=?2,
             ended_at=COALESCE(?3,ended_at) WHERE id=?4",
            params![run_status_to_str(&status), summary, ended_at, run_id],
        )
        .map_err(to_storage_error)?;
    get_run_row(&connection, run_id)
}

pub fn list_runs(database_path: &Path, conversation_id: &str) -> Result<Vec<AgentRun>, AppError> {
    let connection = open_database(database_path)?;
    let mut statement = connection
        .prepare(
            "SELECT id,conversation_id,binding_id,process_id,status,input,limits_json,
             result_summary,stop_reason,started_at,ended_at FROM agent_runs
             WHERE conversation_id=?1 ORDER BY started_at DESC",
        )
        .map_err(to_storage_error)?;
    let rows = statement
        .query_map(params![conversation_id], map_run)
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;
    Ok(rows)
}
