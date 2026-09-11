use std::path::Path;

use crate::error::AppError;
use crate::models::{AgentMessageKind, AgentMessageRole, AgentRun, AppendAgentMessageInput};
use crate::storage::agent_conversation_store::append_message;

pub(super) fn append_run_message(
    database_path: &Path,
    run: &AgentRun,
    role: AgentMessageRole,
    text: &str,
) -> Result<(), AppError> {
    append_message(
        database_path,
        AppendAgentMessageInput {
            conversation_id: run.conversation_id.clone(),
            role,
            kind: AgentMessageKind::Text,
            content: text.into(),
            run_id: Some(run.id.clone()),
            handoff_id: None,
        },
    )?;
    Ok(())
}
