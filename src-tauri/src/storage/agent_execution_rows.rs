use rusqlite::{params, Connection, OptionalExtension};

use crate::error::AppError;
use crate::models::{
    AgentHandoff, AgentHandoffStatus, AgentProcess, AgentProcessStatus, AgentRun, AgentRunStatus,
};
use crate::storage::agent_values::{from_row_json, to_json, to_storage_error};

pub(super) fn insert_process(
    connection: &Connection,
    process: &AgentProcess,
) -> Result<(), AppError> {
    connection
        .execute(
            "INSERT INTO agent_processes
             (id,binding_id,pid,status,protocol_version,started_at,ended_at,exit_code,
              stop_reason,last_heartbeat_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            params![
                process.id,
                process.binding_id,
                process.pid,
                process_status_to_str(&process.status),
                process.protocol_version,
                process.started_at,
                process.ended_at,
                process.exit_code,
                process.stop_reason,
                process.last_heartbeat_at
            ],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

pub(super) fn get_process_row(
    connection: &Connection,
    process_id: &str,
) -> Result<AgentProcess, AppError> {
    connection
        .query_row(
            "SELECT id,binding_id,pid,status,protocol_version,started_at,ended_at,exit_code,
             stop_reason,last_heartbeat_at FROM agent_processes WHERE id=?1",
            params![process_id],
            map_process,
        )
        .optional()
        .map_err(to_storage_error)?
        .ok_or_else(|| not_found("Agent process was not found"))
}

pub(super) fn insert_run(connection: &Connection, run: &AgentRun) -> Result<(), AppError> {
    connection
        .execute(
            "INSERT INTO agent_runs
             (id,conversation_id,binding_id,process_id,status,input,limits_json,result_summary,
              stop_reason,started_at,ended_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
            params![
                run.id,
                run.conversation_id,
                run.binding_id,
                run.process_id,
                run_status_to_str(&run.status),
                run.input,
                to_json(&run.limits)?,
                run.result_summary,
                run.stop_reason,
                run.started_at,
                run.ended_at
            ],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

pub(super) fn get_run_row(connection: &Connection, run_id: &str) -> Result<AgentRun, AppError> {
    connection
        .query_row(
            "SELECT id,conversation_id,binding_id,process_id,status,input,limits_json,
             result_summary,stop_reason,started_at,ended_at FROM agent_runs WHERE id=?1",
            params![run_id],
            map_run,
        )
        .optional()
        .map_err(to_storage_error)?
        .ok_or_else(|| not_found("Agent run was not found"))
}

pub(super) fn insert_handoff(
    connection: &Connection,
    handoff: &AgentHandoff,
) -> Result<(), AppError> {
    connection
        .execute(
            "INSERT INTO agent_handoffs
             (id,source_conversation_id,target_binding_id,target_conversation_id,run_id,task,
              context_references_json,status,result_summary,artifact_references_json,
              created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",
            params![
                handoff.id,
                handoff.source_conversation_id,
                handoff.target_binding_id,
                handoff.target_conversation_id,
                handoff.run_id,
                handoff.task,
                to_json(&handoff.context_references)?,
                handoff_status_to_str(&handoff.status),
                handoff.result_summary,
                to_json(&handoff.artifact_references)?,
                handoff.created_at,
                handoff.updated_at
            ],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

pub(super) fn get_handoff_row(
    connection: &Connection,
    handoff_id: &str,
) -> Result<AgentHandoff, AppError> {
    connection
        .query_row(
            "SELECT id,source_conversation_id,target_binding_id,target_conversation_id,run_id,
             task,context_references_json,status,result_summary,artifact_references_json,
             created_at,updated_at FROM agent_handoffs WHERE id=?1",
            params![handoff_id],
            map_handoff,
        )
        .optional()
        .map_err(to_storage_error)?
        .ok_or_else(|| not_found("Agent handoff was not found"))
}

pub(super) fn map_process(row: &rusqlite::Row<'_>) -> rusqlite::Result<AgentProcess> {
    let status: String = row.get(3)?;
    Ok(AgentProcess {
        id: row.get(0)?,
        binding_id: row.get(1)?,
        pid: row.get(2)?,
        status: process_status_from_str(&status),
        protocol_version: row.get(4)?,
        started_at: row.get(5)?,
        ended_at: row.get(6)?,
        exit_code: row.get(7)?,
        stop_reason: row.get(8)?,
        last_heartbeat_at: row.get(9)?,
    })
}

pub(super) fn map_run(row: &rusqlite::Row<'_>) -> rusqlite::Result<AgentRun> {
    let status: String = row.get(4)?;
    Ok(AgentRun {
        id: row.get(0)?,
        conversation_id: row.get(1)?,
        binding_id: row.get(2)?,
        process_id: row.get(3)?,
        status: run_status_from_str(&status),
        input: row.get(5)?,
        limits: from_row_json(row.get(6)?)?,
        result_summary: row.get(7)?,
        stop_reason: row.get(8)?,
        started_at: row.get(9)?,
        ended_at: row.get(10)?,
    })
}

pub(super) fn map_handoff(row: &rusqlite::Row<'_>) -> rusqlite::Result<AgentHandoff> {
    let status: String = row.get(7)?;
    Ok(AgentHandoff {
        id: row.get(0)?,
        source_conversation_id: row.get(1)?,
        target_binding_id: row.get(2)?,
        target_conversation_id: row.get(3)?,
        run_id: row.get(4)?,
        task: row.get(5)?,
        context_references: from_row_json(row.get(6)?)?,
        status: handoff_status_from_str(&status),
        result_summary: row.get(8)?,
        artifact_references: from_row_json(row.get(9)?)?,
        created_at: row.get(10)?,
        updated_at: row.get(11)?,
    })
}

pub(super) fn process_status_to_str(status: &AgentProcessStatus) -> &'static str {
    match status {
        AgentProcessStatus::Starting => "starting",
        AgentProcessStatus::Idle => "idle",
        AgentProcessStatus::Running => "running",
        AgentProcessStatus::Waiting => "waiting",
        AgentProcessStatus::Failed => "failed",
        AgentProcessStatus::Stopped => "stopped",
        AgentProcessStatus::Interrupted => "interrupted",
    }
}

fn process_status_from_str(value: &str) -> AgentProcessStatus {
    match value {
        "starting" => AgentProcessStatus::Starting,
        "idle" => AgentProcessStatus::Idle,
        "running" => AgentProcessStatus::Running,
        "waiting" => AgentProcessStatus::Waiting,
        "failed" => AgentProcessStatus::Failed,
        "stopped" => AgentProcessStatus::Stopped,
        _ => AgentProcessStatus::Interrupted,
    }
}

pub(super) fn run_status_to_str(status: &AgentRunStatus) -> &'static str {
    match status {
        AgentRunStatus::Pending => "pending",
        AgentRunStatus::Running => "running",
        AgentRunStatus::Waiting => "waiting",
        AgentRunStatus::Completed => "completed",
        AgentRunStatus::Failed => "failed",
        AgentRunStatus::Canceled => "canceled",
    }
}

fn run_status_from_str(value: &str) -> AgentRunStatus {
    match value {
        "pending" => AgentRunStatus::Pending,
        "running" => AgentRunStatus::Running,
        "waiting" => AgentRunStatus::Waiting,
        "completed" => AgentRunStatus::Completed,
        "failed" => AgentRunStatus::Failed,
        _ => AgentRunStatus::Canceled,
    }
}

pub(super) fn handoff_status_to_str(status: &AgentHandoffStatus) -> &'static str {
    match status {
        AgentHandoffStatus::Proposed => "proposed",
        AgentHandoffStatus::Confirmed => "confirmed",
        AgentHandoffStatus::Running => "running",
        AgentHandoffStatus::Completed => "completed",
        AgentHandoffStatus::Failed => "failed",
        AgentHandoffStatus::Canceled => "canceled",
        AgentHandoffStatus::Rejected => "rejected",
    }
}

fn handoff_status_from_str(value: &str) -> AgentHandoffStatus {
    match value {
        "confirmed" => AgentHandoffStatus::Confirmed,
        "running" => AgentHandoffStatus::Running,
        "completed" => AgentHandoffStatus::Completed,
        "failed" => AgentHandoffStatus::Failed,
        "canceled" => AgentHandoffStatus::Canceled,
        "rejected" => AgentHandoffStatus::Rejected,
        _ => AgentHandoffStatus::Proposed,
    }
}

fn not_found(message: &str) -> AppError {
    AppError::validation(message, "requested Agent execution record was not found")
}
