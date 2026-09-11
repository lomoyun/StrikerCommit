use std::path::Path;

use tauri::ipc::Channel;

use crate::agent::run_support::append_run_message;
use crate::error::AppError;
use crate::models::{
    AgentHandoffStatus, AgentMessageRole, AgentRun, AgentRunEvent, AgentRunStatus,
};
use crate::storage::agent_execution_store::update_run_status;
use crate::storage::agent_handoff_store::finish_handoff_for_run;

pub(super) fn append_user_message(
    database_path: &Path,
    run: &AgentRun,
    text: &str,
) -> Result<(), AppError> {
    append_run_message(database_path, run, AgentMessageRole::User, text)
}

pub(super) fn append_assistant_message(
    database_path: &Path,
    run: &AgentRun,
    text: &str,
) -> Result<(), AppError> {
    append_run_message(database_path, run, AgentMessageRole::Assistant, text)
}

pub(super) fn send_terminal_status(
    database_path: &Path,
    run: &AgentRun,
    status: AgentRunStatus,
    channel: &Channel<AgentRunEvent>,
) {
    if let Ok(run) = update_run_status(database_path, &run.id, status, None) {
        let _ = channel.send(AgentRunEvent::RunStatus { run });
    }
}

pub(super) fn fail_system_run(
    database_path: &Path,
    run: &AgentRun,
    code: &str,
    message: &str,
    channel: &Channel<AgentRunEvent>,
) {
    send_terminal_status(database_path, run, AgentRunStatus::Failed, channel);
    let _ = finish_handoff_for_run(database_path, &run.id, AgentHandoffStatus::Failed, None);
    let _ = channel.send(AgentRunEvent::Error {
        run_id: Some(run.id.clone()),
        code: code.into(),
        message: message.into(),
        recoverable: true,
    });
}
