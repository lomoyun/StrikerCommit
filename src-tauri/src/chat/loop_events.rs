use crate::chat::loop_types::{
    AgentLoopOutput, AgentLoopState, AgentLoopStatus, LoopConfig, LoopStopReason,
};
use crate::chat::model_event::{ModelStepFailure, TokenUsage};
use crate::chat::types::{ChatStreamEvent, LlmError};
use tokio_util::sync::CancellationToken;

pub trait LoopEventSink: Send + Sync {
    fn send(&self, event: ChatStreamEvent);

    fn cancellation_token(&self) -> CancellationToken {
        CancellationToken::new()
    }
}

pub(crate) fn merge_usage(
    current: Option<TokenUsage>,
    next: Option<TokenUsage>,
) -> Option<TokenUsage> {
    match (current, next) {
        (Some(current), Some(next)) => Some(TokenUsage {
            input_tokens: current.input_tokens + next.input_tokens,
            output_tokens: current.output_tokens + next.output_tokens,
        }),
        (current @ Some(_), None) => current,
        (None, next) => next,
    }
}

pub(crate) fn finish_empty(
    reason: LoopStopReason,
    sink: Option<&dyn LoopEventSink>,
) -> AgentLoopOutput {
    let state = AgentLoopState {
        conversation: Vec::new(),
        instructions: Vec::new(),
        context: Vec::new(),
        step_index: 0,
        total_tool_calls: 0,
        status: status_for(&reason),
        config: LoopConfig::default(),
        session_id: None,
        model: None,
    };
    finish(state, reason, String::new(), None, sink)
}

pub(crate) fn finish(
    mut state: AgentLoopState,
    reason: LoopStopReason,
    final_text: String,
    usage: Option<TokenUsage>,
    sink: Option<&dyn LoopEventSink>,
) -> AgentLoopOutput {
    state.status = status_for(&reason);
    if let Some(usage) = &usage {
        send_event(
            sink,
            ChatStreamEvent::Usage {
                input_tokens: usage.input_tokens,
                output_tokens: usage.output_tokens,
            },
        );
    }
    send_event(sink, terminal_event(&reason, &final_text));
    AgentLoopOutput {
        stop_reason: reason,
        final_text,
        state,
        usage,
    }
}

pub(crate) fn finish_step_failure(
    state: AgentLoopState,
    failure: ModelStepFailure,
    final_text: String,
    usage: Option<TokenUsage>,
    sink: Option<&dyn LoopEventSink>,
) -> AgentLoopOutput {
    let reason = match failure {
        ModelStepFailure::Canceled => LoopStopReason::Canceled,
        ModelStepFailure::ProviderError {
            code,
            message,
            recoverable,
        } => LoopStopReason::ProviderError {
            code,
            message,
            recoverable,
        },
    };
    finish(state, reason, final_text, usage, sink)
}

pub(crate) fn provider_failure(error: LlmError) -> ModelStepFailure {
    let event = error.to_event();
    let ChatStreamEvent::Error {
        code,
        message,
        recoverable,
    } = event
    else {
        unreachable!("LlmError always maps to an error event")
    };
    ModelStepFailure::ProviderError {
        code,
        message,
        recoverable,
    }
}

pub(crate) fn send_event(sink: Option<&dyn LoopEventSink>, event: ChatStreamEvent) {
    if let Some(sink) = sink {
        sink.send(event);
    }
}

fn terminal_event(reason: &LoopStopReason, final_text: &str) -> ChatStreamEvent {
    match reason {
        LoopStopReason::FinalAnswer => ChatStreamEvent::Done {
            full_text: final_text.to_string(),
        },
        LoopStopReason::Canceled => ChatStreamEvent::Canceled,
        LoopStopReason::ProviderError {
            code,
            message,
            recoverable,
        } => ChatStreamEvent::Error {
            code: code.clone(),
            message: message.clone(),
            recoverable: *recoverable,
        },
        reason => ChatStreamEvent::Error {
            code: stop_code(reason).to_string(),
            message: format!("agent runtime stopped: {reason:?}"),
            recoverable: true,
        },
    }
}

fn stop_code(reason: &LoopStopReason) -> &'static str {
    match reason {
        LoopStopReason::MaxStepsReached { .. } => "AgentMaxSteps",
        LoopStopReason::MaxToolCallsReached { .. } => "AgentMaxToolCalls",
        LoopStopReason::Timeout => "AgentTimeout",
        LoopStopReason::ToolError { .. } => "AgentToolError",
        LoopStopReason::UnsupportedTool { .. } => "AgentUnsupportedTool",
        LoopStopReason::ConfirmationRequired { .. } => "AgentConfirmationRequired",
        LoopStopReason::InvalidInput { .. } => "AgentInvalidInput",
        _ => "AgentRuntimeStopped",
    }
}

fn status_for(reason: &LoopStopReason) -> AgentLoopStatus {
    match reason {
        LoopStopReason::FinalAnswer => AgentLoopStatus::Final,
        LoopStopReason::Canceled => AgentLoopStatus::Canceled,
        LoopStopReason::ProviderError { .. }
        | LoopStopReason::ToolError { .. }
        | LoopStopReason::InvalidInput { .. }
        | LoopStopReason::Timeout => AgentLoopStatus::Error,
        _ => AgentLoopStatus::Stopped,
    }
}
