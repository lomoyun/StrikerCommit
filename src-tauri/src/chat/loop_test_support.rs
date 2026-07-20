use std::cell::RefCell;
use std::collections::VecDeque;

use tokio_util::sync::CancellationToken;

use crate::chat::loop_service::{
    run_agent_loop, AgentLoopInput, AgentLoopOutput, AgentLoopRuntime, LoopModel,
};
use crate::chat::model::{AgentRequest, ContentBlock};
use crate::chat::model_event::{ModelEvent, ModelStepFailure, ModelStepOutput};
use crate::chat::tools::{ToolCall, ToolDefinition, ToolExecutionResult, ToolRegistry, ToolSafety};

pub struct ScriptedModel {
    steps: VecDeque<Result<ModelStepOutput, ModelStepFailure>>,
    pub requests: Vec<AgentRequest>,
}

impl ScriptedModel {
    pub fn new(steps: Vec<Result<ModelStepOutput, ModelStepFailure>>) -> Self {
        Self {
            steps: VecDeque::from(steps),
            requests: Vec::new(),
        }
    }
}

impl LoopModel for ScriptedModel {
    fn run_step(
        &mut self,
        request: AgentRequest,
        cancel: &CancellationToken,
    ) -> Result<ModelStepOutput, ModelStepFailure> {
        if cancel.is_cancelled() {
            return Err(ModelStepFailure::Canceled);
        }
        self.requests.push(request);
        self.steps.pop_front().unwrap_or_else(|| {
            Err(ModelStepFailure::ProviderError {
                code: "NoScript".to_string(),
                message: "no scripted model step".to_string(),
                recoverable: true,
            })
        })
    }
}

pub struct FakeRegistry {
    definitions: Vec<ToolDefinition>,
    results: RefCell<VecDeque<ToolExecutionResult>>,
    calls: RefCell<Vec<ToolCall>>,
}

impl FakeRegistry {
    pub fn new(definitions: Vec<ToolDefinition>, results: Vec<ToolExecutionResult>) -> Self {
        Self {
            definitions,
            results: RefCell::new(VecDeque::from(results)),
            calls: RefCell::new(Vec::new()),
        }
    }

    pub fn calls(&self) -> Vec<ToolCall> {
        self.calls.borrow().clone()
    }
}

impl ToolRegistry for FakeRegistry {
    fn list_definitions(&self) -> Vec<ToolDefinition> {
        self.definitions.clone()
    }

    fn execute(&self, call: &ToolCall) -> ToolExecutionResult {
        self.calls.borrow_mut().push(call.clone());
        self.results.borrow_mut().pop_front().unwrap_or_else(|| {
            ToolExecutionResult::error(&call.id, &call.name, "missing fake result")
        })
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
    model: &mut ScriptedModel,
    registry: &FakeRegistry,
    cancel: CancellationToken,
) -> AgentLoopOutput {
    run_agent_loop(
        input,
        AgentLoopRuntime {
            model,
            tools: registry,
            cancel,
        },
    )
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
