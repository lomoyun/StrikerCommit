use serde::{Deserialize, Serialize};

use super::{AgentHandoff, AgentProcess, AgentRun, AgentRunLimits};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct StartAgentRunInput {
    pub conversation_id: String,
    pub binding_id: String,
    pub message: String,
    pub limits: Option<AgentRunLimits>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ConfirmAgentHandoffInput {
    pub handoff_id: String,
    pub limits: Option<AgentRunLimits>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum AgentRunEvent {
    ProcessStatus {
        process: AgentProcess,
    },
    MessageDelta {
        run_id: String,
        conversation_id: String,
        text: String,
    },
    ToolActivity {
        run_id: String,
        name: String,
        status: String,
        summary: String,
    },
    RunStatus {
        run: AgentRun,
    },
    HandoffStatus {
        handoff: AgentHandoff,
    },
    Completed {
        run: AgentRun,
        full_text: String,
    },
    Error {
        run_id: Option<String>,
        code: String,
        message: String,
        recoverable: bool,
    },
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{AgentProcessStatus, AgentRunStatus};

    #[test]
    fn agent_run_event_uses_camel_case_tagged_contract() {
        let run = AgentRun {
            id: "run-1".into(),
            conversation_id: "conversation-1".into(),
            binding_id: "binding-1".into(),
            process_id: None,
            status: AgentRunStatus::Completed,
            input: "Review this".into(),
            limits: AgentRunLimits {
                timeout_ms: 30_000,
                max_output_chars: 8_000,
            },
            result_summary: Some("Done".into()),
            stop_reason: Some("completed".into()),
            started_at: "1".into(),
            ended_at: Some("2".into()),
        };

        let value = serde_json::to_value(AgentRunEvent::Completed {
            run,
            full_text: "Done".into(),
        })
        .expect("serialize event");

        assert_eq!("completed", value["kind"]);
        assert_eq!("conversation-1", value["run"]["conversationId"]);
        assert_eq!(8_000, value["run"]["limits"]["maxOutputChars"]);
        assert!(matches!(
            AgentProcessStatus::Interrupted,
            AgentProcessStatus::Interrupted
        ));
    }
}
