#![allow(dead_code)]

use futures::StreamExt;
use tokio::time::{sleep_until, Instant};
use tokio_util::sync::CancellationToken;

pub use crate::chat::loop_events::LoopEventSink;
use crate::chat::loop_events::{
    finish, finish_empty, finish_step_failure, merge_usage, provider_failure, send_event,
};
pub use crate::chat::loop_types::{
    AgentLoopInput, AgentLoopOutput, AgentLoopState, AgentLoopStatus, LoopStopReason,
};
use crate::chat::model::{
    AgentMessage, AgentMetadata, AgentRequest, AgentRole, ContentBlock, GenerationConfig,
};
use crate::chat::model_event::{ModelEvent, ModelStepFailure, ModelStepOutput};
use crate::chat::provider::ModelProvider;
use crate::chat::tool_loop::{check_tool_limits, execute_tool_calls, ToolLoopRuntime};
use crate::chat::tools::{ToolDefinition, ToolRegistry};
use crate::chat::types::ChatStreamEvent;

pub struct AgentLoopRuntime<'a> {
    pub provider: &'a dyn ModelProvider,
    pub tools: &'a dyn ToolRegistry,
    pub cancel: CancellationToken,
    pub sink: Option<&'a dyn LoopEventSink>,
}

pub async fn run_agent_loop(
    input: AgentLoopInput,
    runtime: AgentLoopRuntime<'_>,
) -> AgentLoopOutput {
    let mut state = match initialize_state(input) {
        Ok(state) => state,
        Err(reason) => return finish_empty(reason, runtime.sink),
    };
    let deadline = state
        .config
        .timeout_ms
        .map(|timeout| Instant::now() + std::time::Duration::from_millis(timeout));
    let mut usage = None;
    let mut visible_text = String::new();

    loop {
        if runtime.cancel.is_cancelled() {
            return finish(
                state,
                LoopStopReason::Canceled,
                visible_text,
                usage,
                runtime.sink,
            );
        }
        if deadline.is_some_and(|value| Instant::now() >= value) {
            return finish(
                state,
                LoopStopReason::Timeout,
                visible_text,
                usage,
                runtime.sink,
            );
        }
        if state.step_index >= state.config.max_steps {
            let max_steps = state.config.max_steps;
            return finish(
                state,
                LoopStopReason::MaxStepsReached { max_steps },
                visible_text,
                usage,
                runtime.sink,
            );
        }

        state.status = AgentLoopStatus::RunningModel;
        let request = build_agent_request(&state);
        let definitions = visible_tool_definitions(runtime.provider, runtime.tools);
        let step = match run_model_step(
            runtime.provider,
            request,
            definitions,
            &runtime.cancel,
            deadline,
            runtime.sink,
        )
        .await
        {
            Ok(step) => step,
            Err(StepRunError::TimedOut) => {
                return finish(
                    state,
                    LoopStopReason::Timeout,
                    visible_text,
                    usage,
                    runtime.sink,
                )
            }
            Err(StepRunError::Model(failure)) => {
                return finish_step_failure(state, failure, visible_text, usage, runtime.sink)
            }
        };

        if runtime.cancel.is_cancelled() {
            visible_text.push_str(&step.assistant_text);
            return finish(
                state,
                LoopStopReason::Canceled,
                visible_text,
                usage,
                runtime.sink,
            );
        }
        usage = merge_usage(usage, step.usage.clone());
        visible_text.push_str(&step.assistant_text);
        state.step_index += 1;
        append_assistant_message(&mut state, &step);
        if step.tool_calls.is_empty() {
            return finish(
                state,
                LoopStopReason::FinalAnswer,
                visible_text,
                usage,
                runtime.sink,
            );
        }
        if let Some(reason) = check_tool_limits(&state, &step.tool_calls) {
            return finish(state, reason, visible_text, usage, runtime.sink);
        }

        state.status = AgentLoopStatus::ExecutingTools;
        state.total_tool_calls += step.tool_calls.len() as u32;
        let tool_runtime = ToolLoopRuntime {
            registry: runtime.tools,
            cancel: &runtime.cancel,
        };
        if let Some(reason) = execute_tools_blocking(&mut state, &step.tool_calls, tool_runtime) {
            return finish(state, reason, visible_text, usage, runtime.sink);
        }
    }
}

fn execute_tools_blocking(
    state: &mut AgentLoopState,
    calls: &[crate::chat::tools::ToolCall],
    runtime: ToolLoopRuntime<'_>,
) -> Option<LoopStopReason> {
    if tokio::runtime::Handle::current().runtime_flavor()
        == tokio::runtime::RuntimeFlavor::MultiThread
    {
        tokio::task::block_in_place(|| execute_tool_calls(state, calls, runtime))
    } else {
        execute_tool_calls(state, calls, runtime)
    }
}

#[derive(Debug)]
enum StepRunError {
    Model(ModelStepFailure),
    TimedOut,
}

async fn run_model_step(
    provider: &dyn ModelProvider,
    request: AgentRequest,
    definitions: Vec<ToolDefinition>,
    cancel: &CancellationToken,
    deadline: Option<Instant>,
    sink: Option<&dyn LoopEventSink>,
) -> Result<ModelStepOutput, StepRunError> {
    let mut stream = provider
        .stream_step(request, definitions, cancel.clone())
        .map_err(|error| StepRunError::Model(provider_failure(error)))?;
    let mut events = Vec::new();

    loop {
        let event = next_model_event(&mut stream, cancel, deadline).await?;
        let Some(event) = event else { break };
        if let ModelEvent::Delta { text } = &event {
            send_event(sink, ChatStreamEvent::Delta { text: text.clone() });
        }
        let terminal = matches!(
            event,
            ModelEvent::Done | ModelEvent::Canceled | ModelEvent::Error { .. }
        );
        events.push(event);
        if terminal {
            break;
        }
    }

    ModelStepOutput::from_events(events).map_err(StepRunError::Model)
}

async fn next_model_event(
    stream: &mut futures::stream::BoxStream<'static, ModelEvent>,
    cancel: &CancellationToken,
    deadline: Option<Instant>,
) -> Result<Option<ModelEvent>, StepRunError> {
    if let Some(deadline) = deadline {
        tokio::select! {
            _ = cancel.cancelled() => Err(StepRunError::Model(ModelStepFailure::Canceled)),
            _ = sleep_until(deadline) => Err(StepRunError::TimedOut),
            event = stream.next() => Ok(event),
        }
    } else {
        tokio::select! {
            _ = cancel.cancelled() => Err(StepRunError::Model(ModelStepFailure::Canceled)),
            event = stream.next() => Ok(event),
        }
    }
}

fn visible_tool_definitions(
    provider: &dyn ModelProvider,
    registry: &dyn ToolRegistry,
) -> Vec<ToolDefinition> {
    if !provider.capabilities().tools {
        return Vec::new();
    }
    registry
        .list_definitions()
        .into_iter()
        .filter(|definition| definition.visible_to_model)
        .collect()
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
    content.extend(step.tool_calls.iter().map(|call| ContentBlock::ToolCall {
        id: call.id.clone(),
        name: call.name.clone(),
        arguments_json: call.arguments_json.clone(),
    }));
    if !content.is_empty() {
        state.conversation.push(AgentMessage {
            role: AgentRole::Assistant,
            content,
        });
    }
}
