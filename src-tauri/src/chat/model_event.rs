#![allow(dead_code)]

use crate::chat::tools::ToolCall;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TokenUsage {
    pub input_tokens: u32,
    pub output_tokens: u32,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ModelEvent {
    Delta {
        text: String,
    },
    ToolCallStart {
        id: String,
        name: String,
    },
    ToolCallDelta {
        id: String,
        arguments_delta: String,
    },
    ToolCallDone {
        id: String,
        name: String,
        arguments_json: String,
    },
    Usage(TokenUsage),
    Done,
    Error {
        code: String,
        message: String,
        recoverable: bool,
    },
    Canceled,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ModelStepFailure {
    ProviderError {
        code: String,
        message: String,
        recoverable: bool,
    },
    Canceled,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ModelStepOutput {
    pub assistant_text: String,
    pub tool_calls: Vec<ToolCall>,
    pub usage: Option<TokenUsage>,
}

impl ModelStepOutput {
    pub fn from_events(events: Vec<ModelEvent>) -> Result<Self, ModelStepFailure> {
        let mut output = Self::default();
        let mut builders = Vec::<ToolCallBuilder>::new();

        for event in events {
            apply_event(&mut output, &mut builders, event)?;
        }

        Ok(output)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
struct ToolCallBuilder {
    id: String,
    name: String,
    arguments_json: String,
}

impl ToolCallBuilder {
    fn new(id: String, name: String) -> Self {
        Self {
            id,
            name,
            arguments_json: String::new(),
        }
    }
}

fn apply_event(
    output: &mut ModelStepOutput,
    builders: &mut Vec<ToolCallBuilder>,
    event: ModelEvent,
) -> Result<(), ModelStepFailure> {
    match event {
        ModelEvent::Delta { text } => output.assistant_text.push_str(&text),
        ModelEvent::ToolCallStart { id, name } => builders.push(ToolCallBuilder::new(id, name)),
        ModelEvent::ToolCallDelta {
            id,
            arguments_delta,
        } => push_tool_delta(builders, id, arguments_delta),
        ModelEvent::ToolCallDone {
            id,
            name,
            arguments_json,
        } => finish_tool_call(output, builders, id, name, arguments_json),
        ModelEvent::Usage(usage) => output.usage = Some(usage),
        ModelEvent::Done => {}
        ModelEvent::Error {
            code,
            message,
            recoverable,
        } => {
            return Err(ModelStepFailure::ProviderError {
                code,
                message,
                recoverable,
            });
        }
        ModelEvent::Canceled => return Err(ModelStepFailure::Canceled),
    }
    Ok(())
}

fn push_tool_delta(builders: &mut Vec<ToolCallBuilder>, id: String, arguments_delta: String) {
    if let Some(builder) = builders.iter_mut().find(|builder| builder.id == id) {
        builder.arguments_json.push_str(&arguments_delta);
    } else {
        let mut builder = ToolCallBuilder::new(id, String::new());
        builder.arguments_json.push_str(&arguments_delta);
        builders.push(builder);
    }
}

fn finish_tool_call(
    output: &mut ModelStepOutput,
    builders: &mut Vec<ToolCallBuilder>,
    id: String,
    name: String,
    arguments_json: String,
) {
    let from_delta = builders
        .iter()
        .position(|builder| builder.id == id)
        .map(|index| builders.remove(index));
    let arguments = match (arguments_json.is_empty(), from_delta) {
        (true, Some(builder)) => builder.arguments_json,
        _ => arguments_json,
    };
    output.tool_calls.push(ToolCall::new(id, name, arguments));
}
