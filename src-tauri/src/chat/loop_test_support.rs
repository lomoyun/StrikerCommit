use std::collections::VecDeque;
use std::sync::Mutex;

use futures::stream::{self, BoxStream, StreamExt};
use tokio_util::sync::CancellationToken;

use crate::chat::loop_service::{
    run_agent_loop, AgentLoopInput, AgentLoopOutput, AgentLoopRuntime, LoopEventSink,
};
use crate::chat::model::{AgentRequest, ContentBlock, ProviderCapabilities};
use crate::chat::model_event::{ModelEvent, ModelStepFailure, ModelStepOutput};
use crate::chat::provider::ModelProvider;
use crate::chat::tools::{ToolCall, ToolDefinition, ToolExecutionResult, ToolRegistry, ToolSafety};
use crate::chat::types::{ChatStreamEvent, LlmError};

pub struct ScriptedModel {
    steps: Mutex<VecDeque<Result<ModelStepOutput, ModelStepFailure>>>,
    requests: Mutex<Vec<AgentRequest>>,
    definitions: Mutex<Vec<Vec<ToolDefinition>>>,
}

impl ScriptedModel {
    pub fn new(steps: Vec<Result<ModelStepOutput, ModelStepFailure>>) -> Self {
        Self {
            steps: Mutex::new(VecDeque::from(steps)),
            requests: Mutex::new(Vec::new()),
            definitions: Mutex::new(Vec::new()),
        }
    }

    pub fn requests(&self) -> Vec<AgentRequest> {
        self.requests.lock().expect("requests lock").clone()
    }

    pub fn definitions(&self) -> Vec<Vec<ToolDefinition>> {
        self.definitions.lock().expect("definitions lock").clone()
    }
}

impl ModelProvider for ScriptedModel {
    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            text: true,
            context: true,
            tools: true,
            multimodal: false,
        }
    }

    fn stream_step(
        &self,
        request: AgentRequest,
        tools: Vec<ToolDefinition>,
        cancel: CancellationToken,
    ) -> Result<BoxStream<'static, ModelEvent>, LlmError> {
        self.requests.lock().expect("requests lock").push(request);
        self.definitions
            .lock()
            .expect("definitions lock")
            .push(tools);
        if cancel.is_cancelled() {
            return Ok(stream::iter(vec![ModelEvent::Canceled]).boxed());
        }
        let step = self
            .steps
            .lock()
            .expect("steps lock")
            .pop_front()
            .unwrap_or_else(|| {
                Err(ModelStepFailure::ProviderError {
                    code: "NoScript".to_string(),
                    message: "no scripted model step".to_string(),
                    recoverable: true,
                })
            });
        Ok(stream::iter(events_for_step(step)).boxed())
    }
}

fn events_for_step(step: Result<ModelStepOutput, ModelStepFailure>) -> Vec<ModelEvent> {
    match step {
        Ok(step) => {
            let mut events = Vec::new();
            if !step.assistant_text.is_empty() {
                events.push(ModelEvent::Delta {
                    text: step.assistant_text,
                });
            }
            for call in step.tool_calls {
                events.push(ModelEvent::ToolCallStart {
                    id: call.id.clone(),
                    name: call.name.clone(),
                });
                events.push(ModelEvent::ToolCallDone {
                    id: call.id,
                    name: call.name,
                    arguments_json: call.arguments_json,
                });
            }
            if let Some(usage) = step.usage {
                events.push(ModelEvent::Usage(usage));
            }
            events.push(ModelEvent::Done);
            events
        }
        Err(ModelStepFailure::Canceled) => vec![ModelEvent::Canceled],
        Err(ModelStepFailure::ProviderError {
            code,
            message,
            recoverable,
        }) => vec![ModelEvent::Error {
            code,
            message,
            recoverable,
        }],
    }
}

pub struct FakeRegistry {
    definitions: Vec<ToolDefinition>,
    results: Mutex<VecDeque<ToolExecutionResult>>,
    calls: Mutex<Vec<ToolCall>>,
}

impl FakeRegistry {
    pub fn new(definitions: Vec<ToolDefinition>, results: Vec<ToolExecutionResult>) -> Self {
        Self {
            definitions,
            results: Mutex::new(VecDeque::from(results)),
            calls: Mutex::new(Vec::new()),
        }
    }

    pub fn calls(&self) -> Vec<ToolCall> {
        self.calls.lock().expect("calls lock").clone()
    }
}

impl ToolRegistry for FakeRegistry {
    fn list_definitions(&self) -> Vec<ToolDefinition> {
        self.definitions.clone()
    }

    fn execute(&self, call: &ToolCall) -> ToolExecutionResult {
        self.calls.lock().expect("calls lock").push(call.clone());
        self.results
            .lock()
            .expect("results lock")
            .pop_front()
            .unwrap_or_else(|| {
                ToolExecutionResult::error(&call.id, &call.name, "missing fake result")
            })
    }
}

#[derive(Default)]
pub struct RecordingSink {
    events: Mutex<Vec<ChatStreamEvent>>,
}

impl RecordingSink {
    pub fn events(&self) -> Vec<ChatStreamEvent> {
        self.events.lock().expect("events lock").clone()
    }
}

impl LoopEventSink for RecordingSink {
    fn send(&self, event: ChatStreamEvent) {
        self.events.lock().expect("events lock").push(event);
    }
}

pub fn read_only_tool(name: &str) -> ToolDefinition {
    ToolDefinition::read_only(name, "test read-only tool", "{}")
}

pub fn confirmation_tool(name: &str) -> ToolDefinition {
    let mut definition = read_only_tool(name);
    definition.safety = ToolSafety::RequiresConfirmation;
    definition
}

pub fn text_step(text: &str) -> Result<ModelStepOutput, ModelStepFailure> {
    Ok(ModelStepOutput::from_events(vec![
        ModelEvent::Delta {
            text: text.to_string(),
        },
        ModelEvent::Done,
    ])
    .expect("text events collect"))
}

pub fn tool_step(call: ToolCall) -> Result<ModelStepOutput, ModelStepFailure> {
    Ok(ModelStepOutput::from_events(vec![
        ModelEvent::ToolCallStart {
            id: call.id.clone(),
            name: call.name.clone(),
        },
        ModelEvent::ToolCallDelta {
            id: call.id.clone(),
            arguments_delta: call.arguments_json,
        },
        ModelEvent::ToolCallDone {
            id: call.id,
            name: call.name,
            arguments_json: String::new(),
        },
        ModelEvent::Done,
    ])
    .expect("tool events collect"))
}

pub fn output_for(
    input: AgentLoopInput,
    model: &ScriptedModel,
    registry: &dyn ToolRegistry,
    cancel: CancellationToken,
) -> AgentLoopOutput {
    output_for_with_sink(input, model, registry, cancel, None)
}

pub fn output_for_with_sink(
    input: AgentLoopInput,
    model: &ScriptedModel,
    registry: &dyn ToolRegistry,
    cancel: CancellationToken,
    sink: Option<&dyn LoopEventSink>,
) -> AgentLoopOutput {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .expect("test runtime")
        .block_on(run_agent_loop(
            input,
            AgentLoopRuntime {
                provider: model,
                tools: registry,
                cancel,
                sink,
            },
        ))
}

pub fn has_tool_call(blocks: &[ContentBlock], name: &str) -> bool {
    blocks.iter().any(|block| {
        matches!(
            block,
            ContentBlock::ToolCall {
                name: tool_name,
                ..
            } if tool_name == name
        )
    })
}

pub fn has_tool_result(blocks: &[ContentBlock], id: &str) -> bool {
    blocks.iter().any(
        |block| matches!(block, ContentBlock::ToolResult { id: result_id, .. } if result_id == id),
    )
}

pub fn excessive_tool_output(tool_calls: Vec<ToolCall>) -> ModelStepOutput {
    ModelStepOutput {
        assistant_text: String::new(),
        tool_calls,
        usage: None,
    }
}
