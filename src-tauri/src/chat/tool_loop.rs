#![allow(dead_code)]

use tokio_util::sync::CancellationToken;

use crate::chat::loop_types::{AgentLoopState, LoopConfig, LoopStopReason};
use crate::chat::model::{AgentMessage, AgentRole, ContentBlock};
use crate::chat::tools::{
    validate_tool_arguments, ToolCall, ToolDefinition, ToolExecutionResult, ToolExecutionStatus,
    ToolRegistry, ToolSafety,
};

pub struct ToolLoopRuntime<'a> {
    pub registry: &'a dyn ToolRegistry,
    pub cancel: &'a CancellationToken,
}

pub fn check_tool_limits(state: &AgentLoopState, calls: &[ToolCall]) -> Option<LoopStopReason> {
    let per_step = state.config.max_tool_calls_per_step;
    if calls.len() as u32 > per_step {
        return Some(LoopStopReason::MaxToolCallsReached { limit: per_step });
    }
    let total = state.total_tool_calls + calls.len() as u32;
    if total > state.config.max_total_tool_calls {
        return Some(LoopStopReason::MaxToolCallsReached {
            limit: state.config.max_total_tool_calls,
        });
    }
    None
}

pub fn execute_tool_calls(
    state: &mut AgentLoopState,
    calls: &[ToolCall],
    runtime: ToolLoopRuntime<'_>,
) -> Option<LoopStopReason> {
    let context = ToolExecutionContext::new(runtime.registry, runtime.cancel, state.config);
    for call in calls {
        if context.cancel.is_cancelled() {
            return Some(LoopStopReason::Canceled);
        }
        if let Some(reason) = execute_one_tool(state, call, &context) {
            return Some(reason);
        }
    }
    None
}

struct ToolExecutionContext<'a> {
    registry: &'a dyn ToolRegistry,
    cancel: &'a CancellationToken,
    definitions: Vec<ToolDefinition>,
    config: LoopConfig,
}

impl<'a> ToolExecutionContext<'a> {
    fn new(
        registry: &'a dyn ToolRegistry,
        cancel: &'a CancellationToken,
        config: LoopConfig,
    ) -> Self {
        Self {
            registry,
            cancel,
            definitions: registry.list_definitions(),
            config,
        }
    }

    fn definition_for(&self, name: &str) -> Option<&ToolDefinition> {
        self.definitions.iter().find(|tool| tool.name == name)
    }
}

fn execute_one_tool(
    state: &mut AgentLoopState,
    call: &ToolCall,
    context: &ToolExecutionContext<'_>,
) -> Option<LoopStopReason> {
    let definition = match context.definition_for(&call.name) {
        Some(definition) => definition,
        None => {
            return Some(LoopStopReason::UnsupportedTool {
                name: call.name.clone(),
            })
        }
    };
    if requires_confirmation(definition) {
        return Some(LoopStopReason::ConfirmationRequired {
            tool_name: call.name.clone(),
            call_id: call.id.clone(),
        });
    }
    if let Err(message) = validate_tool_arguments(call, &definition.input_schema_json) {
        return handle_tool_error(state, call, message, context.config.stop_on_tool_error);
    }

    let result = bound_tool_result(context.registry.execute(call), definition);
    append_tool_result(state, &result);
    match result.status {
        ToolExecutionStatus::Success => None,
        ToolExecutionStatus::ConfirmationRequired => Some(LoopStopReason::ConfirmationRequired {
            tool_name: call.name.clone(),
            call_id: call.id.clone(),
        }),
        ToolExecutionStatus::Error => handle_tool_error(
            state,
            call,
            result.content,
            context.config.stop_on_tool_error,
        ),
    }
}

fn append_tool_result(state: &mut AgentLoopState, result: &ToolExecutionResult) {
    state.conversation.push(AgentMessage {
        role: AgentRole::Tool,
        content: vec![ContentBlock::ToolResult {
            id: result.call_id.clone(),
            content: result.content.clone(),
        }],
    });
}

fn bound_tool_result(
    mut result: ToolExecutionResult,
    definition: &ToolDefinition,
) -> ToolExecutionResult {
    let max_chars = definition.output_budget.max_chars;
    if result.content.chars().count() > max_chars {
        result.content = result.content.chars().take(max_chars).collect();
        result.warning = Some(format!("tool result truncated to {max_chars} characters"));
    }
    result
}

fn requires_confirmation(definition: &ToolDefinition) -> bool {
    matches!(
        definition.safety,
        ToolSafety::RequiresConfirmation | ToolSafety::Destructive
    )
}

fn handle_tool_error(
    state: &mut AgentLoopState,
    call: &ToolCall,
    message: String,
    stop_on_error: bool,
) -> Option<LoopStopReason> {
    let result = ToolExecutionResult::error(&call.id, &call.name, message.clone());
    append_tool_result(state, &result);
    if stop_on_error {
        Some(LoopStopReason::ToolError {
            tool_name: call.name.clone(),
            message,
        })
    } else {
        None
    }
}
