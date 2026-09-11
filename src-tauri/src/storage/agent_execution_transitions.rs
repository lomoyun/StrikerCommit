use crate::error::AppError;
use crate::models::{AgentHandoffStatus, AgentRunStatus};

pub(super) fn validate_run_transition(
    from: &AgentRunStatus,
    to: &AgentRunStatus,
) -> Result<(), AppError> {
    let allowed = matches!(
        (from, to),
        (AgentRunStatus::Pending, AgentRunStatus::Running)
            | (AgentRunStatus::Pending, AgentRunStatus::Canceled)
            | (AgentRunStatus::Running, AgentRunStatus::Waiting)
            | (AgentRunStatus::Waiting, AgentRunStatus::Running)
            | (AgentRunStatus::Running, AgentRunStatus::Completed)
            | (AgentRunStatus::Running, AgentRunStatus::Failed)
            | (AgentRunStatus::Running, AgentRunStatus::Canceled)
            | (AgentRunStatus::Waiting, AgentRunStatus::Canceled)
    );
    require_transition(allowed, "Invalid Agent run status transition")
}

pub(super) fn validate_handoff_transition(
    from: &AgentHandoffStatus,
    to: &AgentHandoffStatus,
) -> Result<(), AppError> {
    let allowed = matches!(
        (from, to),
        (AgentHandoffStatus::Proposed, AgentHandoffStatus::Confirmed)
            | (AgentHandoffStatus::Proposed, AgentHandoffStatus::Rejected)
            | (AgentHandoffStatus::Proposed, AgentHandoffStatus::Canceled)
            | (AgentHandoffStatus::Confirmed, AgentHandoffStatus::Running)
            | (AgentHandoffStatus::Confirmed, AgentHandoffStatus::Canceled)
            | (AgentHandoffStatus::Confirmed, AgentHandoffStatus::Failed)
            | (AgentHandoffStatus::Running, AgentHandoffStatus::Completed)
            | (AgentHandoffStatus::Running, AgentHandoffStatus::Failed)
            | (AgentHandoffStatus::Running, AgentHandoffStatus::Canceled)
    );
    require_transition(allowed, "Invalid Agent handoff status transition")
}

pub(super) fn is_terminal_run(status: &AgentRunStatus) -> bool {
    matches!(
        status,
        AgentRunStatus::Completed | AgentRunStatus::Failed | AgentRunStatus::Canceled
    )
}

pub(super) fn require_change(changed: usize, message: &str) -> Result<(), AppError> {
    require_transition(changed > 0, message)
}

fn require_transition(allowed: bool, message: &str) -> Result<(), AppError> {
    if allowed {
        Ok(())
    } else {
        Err(AppError::validation(
            message,
            "state transition was rejected",
        ))
    }
}
