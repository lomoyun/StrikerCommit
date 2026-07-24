use async_openai::types::chat::{
    ChatCompletionMessageToolCall, ChatCompletionMessageToolCalls,
    ChatCompletionRequestAssistantMessage, ChatCompletionRequestMessage,
    ChatCompletionRequestSystemMessage, ChatCompletionRequestToolMessage,
    ChatCompletionRequestUserMessage, ChatCompletionStreamOptions, ChatCompletionTool,
    ChatCompletionToolChoiceOption, ChatCompletionTools, CreateChatCompletionRequest,
    CreateChatCompletionRequestArgs, FunctionCall, FunctionObject, ToolChoiceOptions,
};

use crate::chat::model::{AgentMessage, AgentRequest, AgentRole, ContentBlock, ContextBlock};
use crate::chat::tools::ToolDefinition;
use crate::chat::types::LlmError;

pub(crate) fn build_openai_request(
    request: AgentRequest,
    default_model: &str,
) -> Result<CreateChatCompletionRequest, LlmError> {
    build_openai_request_with_tools(request, default_model, Vec::new())
}

pub(crate) fn build_openai_request_with_tools(
    request: AgentRequest,
    default_model: &str,
    tools: Vec<ToolDefinition>,
) -> Result<CreateChatCompletionRequest, LlmError> {
    let model = request
        .config
        .model
        .clone()
        .unwrap_or_else(|| default_model.to_string());
    let mut builder = CreateChatCompletionRequestArgs::default();
    builder
        .model(model)
        .messages(to_openai_messages(request)?)
        .stream_options(ChatCompletionStreamOptions {
            include_usage: Some(true),
            include_obfuscation: None,
        });
    if !tools.is_empty() {
        builder
            .tools(compile_tools(tools)?)
            .tool_choice(ChatCompletionToolChoiceOption::Mode(
                ToolChoiceOptions::Auto,
            ));
    }
    builder
        .build()
        .map_err(|error| LlmError::Failed(format!("invalid chat request: {error}")))
}

fn compile_tools(definitions: Vec<ToolDefinition>) -> Result<Vec<ChatCompletionTools>, LlmError> {
    definitions
        .into_iter()
        .map(|definition| {
            let parameters =
                serde_json::from_str(&definition.input_schema_json).map_err(|error| {
                    LlmError::Failed(format!(
                        "invalid schema for tool '{}': {error}",
                        definition.name
                    ))
                })?;
            Ok(ChatCompletionTools::Function(ChatCompletionTool {
                function: FunctionObject {
                    name: definition.name,
                    description: Some(definition.description),
                    parameters: Some(parameters),
                    strict: None,
                },
            }))
        })
        .collect()
}

fn to_openai_messages(
    request: AgentRequest,
) -> Result<Vec<ChatCompletionRequestMessage>, LlmError> {
    let mut messages = Vec::new();
    for instruction in request.instructions {
        messages.push(ChatCompletionRequestMessage::System(system_message(
            instruction.text,
        )));
    }
    if let Some(context) = compile_context_message(request.context) {
        messages.push(ChatCompletionRequestMessage::User(user_message(context)));
    }
    for message in request.messages {
        messages.extend(to_openai_message(message)?);
    }
    Ok(messages)
}

fn to_openai_message(message: AgentMessage) -> Result<Vec<ChatCompletionRequestMessage>, LlmError> {
    match message.role {
        AgentRole::System | AgentRole::Developer => Ok(vec![ChatCompletionRequestMessage::System(
            system_message(compile_text_blocks(message.content)?),
        )]),
        AgentRole::User => Ok(vec![ChatCompletionRequestMessage::User(user_message(
            compile_text_blocks(message.content)?,
        ))]),
        AgentRole::Assistant => Ok(vec![ChatCompletionRequestMessage::Assistant(
            assistant_message(message.content)?,
        )]),
        AgentRole::Tool => tool_messages(message.content),
    }
}

fn assistant_message(
    blocks: Vec<ContentBlock>,
) -> Result<ChatCompletionRequestAssistantMessage, LlmError> {
    let mut text = Vec::new();
    let mut tool_calls = Vec::new();
    for block in blocks {
        match block {
            ContentBlock::Text(value) => text.push(value),
            ContentBlock::Context(context) => text.push(format_context_block(context)),
            ContentBlock::ToolCall {
                id,
                name,
                arguments_json,
            } => tool_calls.push(ChatCompletionMessageToolCalls::Function(
                ChatCompletionMessageToolCall {
                    id,
                    function: FunctionCall {
                        name,
                        arguments: arguments_json,
                    },
                },
            )),
            other => return Err(unsupported_block("assistant", &other)),
        }
    }
    Ok(ChatCompletionRequestAssistantMessage {
        content: (!text.is_empty()).then(|| text.join("\n\n").into()),
        tool_calls: (!tool_calls.is_empty()).then_some(tool_calls),
        ..Default::default()
    })
}

fn tool_messages(blocks: Vec<ContentBlock>) -> Result<Vec<ChatCompletionRequestMessage>, LlmError> {
    if blocks.is_empty() {
        return Err(LlmError::Failed(
            "OpenAI-compatible tool message cannot be empty".to_string(),
        ));
    }
    blocks
        .into_iter()
        .map(|block| match block {
            ContentBlock::ToolResult { id, content } => Ok(ChatCompletionRequestMessage::Tool(
                ChatCompletionRequestToolMessage {
                    content: content.into(),
                    tool_call_id: id,
                },
            )),
            other => Err(unsupported_block("tool", &other)),
        })
        .collect()
}

fn compile_text_blocks(blocks: Vec<ContentBlock>) -> Result<String, LlmError> {
    let mut parts = Vec::new();
    for block in blocks {
        match block {
            ContentBlock::Text(text) => parts.push(text),
            ContentBlock::Context(context) => parts.push(format_context_block(context)),
            other => return Err(unsupported_block("text", &other)),
        }
    }
    Ok(parts.join("\n\n"))
}

fn unsupported_block(role: &str, block: &ContentBlock) -> LlmError {
    LlmError::Failed(format!(
        "OpenAI-compatible {role} message does not support {} blocks",
        block.kind()
    ))
}

fn compile_context_message(context: Vec<ContextBlock>) -> Option<String> {
    (!context.is_empty()).then(|| {
        context
            .into_iter()
            .map(format_context_block)
            .collect::<Vec<_>>()
            .join("\n\n")
    })
}

fn format_context_block(block: ContextBlock) -> String {
    let title = block.title.trim();
    if title.is_empty() {
        block.text
    } else {
        format!("[{}]\n{}", title, block.text)
    }
}

fn system_message(content: String) -> ChatCompletionRequestSystemMessage {
    ChatCompletionRequestSystemMessage {
        content: content.into(),
        ..Default::default()
    }
}

fn user_message(content: String) -> ChatCompletionRequestUserMessage {
    ChatCompletionRequestUserMessage {
        content: content.into(),
        ..Default::default()
    }
}
