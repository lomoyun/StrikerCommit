#![allow(dead_code)]

use tokio_util::sync::CancellationToken;

pub use crate::chat::loop_types::{
    AgentLoopInput, AgentLoopOutput, AgentLoopState, AgentLoopStatus, LoopConfig, LoopStopReason,
};
use crate::chat::model::{
    AgentMessage, AgentMetadata, AgentRequest, AgentRole, ContentBlock, GenerationConfig,
};
use crate::chat::model_event::{ModelStepFailure, ModelStepOutput};
use crate::chat::tool_loop::{check_tool_limits, execute_tool_calls, ToolLoopRuntime};
use crate::chat::tools::ToolRegistry;

pub trait LoopModel {
    fn run_step(
        &mut self,
        request: AgentRequest,
        cancel: &CancellationToken,
    ) -> Result<ModelStepOutput, ModelStepFailure>;
}

pub struct AgentLoopRuntime<'a> {
    pub model: &'a mut dyn LoopModel,
    pub tools: &'a dyn ToolRegistry,
    pub cancel: CancellationToken,
}

pub fn run_agent_loop(input: AgentLoopInput, runtime: AgentLoopRuntime<'_>) -> AgentLoopOutput {
    let mut state = match initialize_state(input) {
        Ok(state) => state,
        Err(reason) => return finish_empty(reason),
    };

    loop {
        if runtime.cancel.is_cancelled() {
            return finish(state, LoopStopReason::Canceled, String::new());
        }
        if state.step_index >= state.config.max_steps {
            return finish_max_steps(state);
        }

        state.status = AgentLoopStatus::RunningModel;
        let request = build_agent_request(&state);
        let step = match runtime.model.run_step(request, &runtime.cancel) {
            Ok(step) => step,
            Err(failure) => return finish_step_failure(state, failure),
        };
        if runtime.cancel.is_cancelled() {
            return finish(state, LoopStopReason::Canceled, step.assistant_text);
        }

        state.step_index += 1;
        append_assistant_message(&mut state, &step);
        if step.tool_calls.is_empty() {
            return finish(state, LoopStopReason::FinalAnswer, step.assistant_text);
        }
        if let Some(reason) = check_tool_limits(&state, &step.tool_calls) {
            return finish(state, reason, step.assistant_text);
        }

        state.status = AgentLoopStatus::ExecutingTools;
        state.total_tool_calls += step.tool_calls.len() as u32;
        let tool_runtime = ToolLoopRuntime {
            registry: runtime.tools,
            cancel: &runtime.cancel,
        };
        if let Some(reason) = execute_tool_calls(&mut state, &step.tool_calls, tool_runtime) {
            return finish(state, reason, step.assistant_text);
        }
    }
}

fn initialize_state(input: AgentLoopInput) -> Result<AgentLoopState, LoopStopReason> {
    if input.user_message.trim().is_empty() {
        return Err(LoopStopReason::InvalidInput {
            message: "user message cannot be empty".to_string(),
        });
    }
    let mut conversation = input.conversation;
    conversation.push(AgentMessage::text(AgentRole::User, input.user_message));
    Ok(AgentLoopState {
        conversation,
        instructions: input.instructions,
        context: input.context,
        step_index: 0,
        total_tool_calls: 0,
        status: AgentLoopStatus::Idle,
        config: input.config,
        session_id: input.session_id,
        model: input.model,
    })
}

fn build_agent_request(state: &AgentLoopState) -> AgentRequest {
    AgentRequest {
        instructions: state.instructions.clone(),
        context: state.context.clone(),
        messages: state.conversation.clone(),
        config: GenerationConfig {
            model: state.model.clone(),
        },
        metadata: AgentMetadata {
            session_id: state.session_id.clone(),
        },
    }
}

fn append_assistant_message(state: &mut AgentLoopState, step: &ModelStepOutput) {
    let mut content = Vec::new();
    if !step.assistant_text.is_empty() {
        content.push(ContentBlock::Text(step.assistant_text.clone()));
    }
    for call in &step.tool_calls {
        content.push(ContentBlock::ToolCall {
            id: call.id.clone(),
            name: call.name.clone(),
            arguments_json: call.arguments_json.clone(),
        });
    }
    if !content.is_empty() {
        state.conversation.push(AgentMessage {
            role: AgentRole::Assistant,
            content,
        });
    }
}

fn finish_empty(reason: LoopStopReason) -> AgentLoopOutput {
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
    AgentLoopOutput {
        stop_reason: reason,
        final_text: String::new(),
        state,
    }
}

fn finish(
    mut state: AgentLoopState,
    reason: LoopStopReason,
    final_text: String,
) -> AgentLoopOutput {
    state.status = status_for(&reason);
    AgentLoopOutput {
        stop_reason: reason,
        final_text,
        state,
    }
}

fn finish_max_steps(state: AgentLoopState) -> AgentLoopOutput {
    let max_steps = state.config.max_steps;
    finish(
        state,
        LoopStopReason::MaxStepsReached { max_steps },
        String::new(),
    )
}

fn finish_step_failure(state: AgentLoopState, failure: ModelStepFailure) -> AgentLoopOutput {
    match failure {
        ModelStepFailure::Canceled => finish(state, LoopStopReason::Canceled, String::new()),
        ModelStepFailure::ProviderError {
            code,
            message,
            recoverable,
        } => finish(
            state,
            LoopStopReason::ProviderError {
                code,
                message,
                recoverable,
            },
            String::new(),
        ),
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
