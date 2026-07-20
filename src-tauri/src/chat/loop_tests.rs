use tokio_util::sync::CancellationToken;

use crate::chat::loop_service::{AgentLoopInput, LoopStopReason};
use crate::chat::loop_test_support::{
    confirmation_tool, excessive_tool_output, has_tool_call, has_tool_result, output_for,
    read_only_tool, text_step, tool_step, FakeRegistry, ScriptedModel,
};
use crate::chat::model::ContentBlock;
use crate::chat::model_event::ModelStepFailure;
use crate::chat::tools::{ToolCall, ToolExecutionResult};

#[test]
fn model_only_loop_returns_final_answer() {
    let mut model = ScriptedModel::new(vec![text_step("final answer")]);
    let registry = FakeRegistry::new(Vec::new(), Vec::new());

    let output = output_for(
        AgentLoopInput::new("what changed?"),
        &mut model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert_eq!(output.final_text, "final answer");
    assert_eq!(model.requests.len(), 1);
    assert!(registry.calls().is_empty());
    assert!(output.state.conversation.iter().any(|message| {
        message
            .content
            .iter()
            .any(|block| matches!(block, ContentBlock::Text(text) if text == "final answer"))
    }));
}

#[test]
fn loop_executes_read_only_tool_and_continues() {
    let call = ToolCall::new("call-1", "lookup", "{\"query\":\"risk\"}");
    let mut model = ScriptedModel::new(vec![tool_step(call.clone()), text_step("done")]);
    let registry = FakeRegistry::new(
        vec![read_only_tool("lookup")],
        vec![ToolExecutionResult::success(
            "call-1",
            "lookup",
            "risk data",
        )],
    );

    let output = output_for(
        AgentLoopInput::new("check risk"),
        &mut model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert_eq!(output.final_text, "done");
    assert_eq!(output.state.total_tool_calls, 1);
    assert_eq!(registry.calls(), vec![call]);
    assert_eq!(model.requests.len(), 2);
    assert!(output
        .state
        .conversation
        .iter()
        .any(|m| has_tool_call(&m.content, "lookup")));
    assert!(model.requests[1]
        .messages
        .iter()
        .any(|m| has_tool_result(&m.content, "call-1")));
}

#[test]
fn max_steps_stops_runaway_tool_loop() {
    let mut input = AgentLoopInput::new("loop");
    input.config.max_steps = 1;
    let call = ToolCall::new("call-1", "lookup", "{}");
    let mut model = ScriptedModel::new(vec![tool_step(call)]);
    let registry = FakeRegistry::new(
        vec![read_only_tool("lookup")],
        vec![ToolExecutionResult::success("call-1", "lookup", "ok")],
    );

    let output = output_for(input, &mut model, &registry, CancellationToken::new());

    assert_eq!(
        output.stop_reason,
        LoopStopReason::MaxStepsReached { max_steps: 1 }
    );
    assert_eq!(output.state.step_index, 1);
}

#[test]
fn max_tool_calls_per_step_is_enforced() {
    let mut input = AgentLoopInput::new("too many");
    input.config.max_tool_calls_per_step = 1;
    let output = excessive_tool_output(vec![
        ToolCall::new("call-1", "lookup", "{}"),
        ToolCall::new("call-2", "lookup", "{}"),
    ]);
    let mut model = ScriptedModel::new(vec![Ok(output)]);
    let registry = FakeRegistry::new(vec![read_only_tool("lookup")], Vec::new());

    let output = output_for(input, &mut model, &registry, CancellationToken::new());

    assert_eq!(
        output.stop_reason,
        LoopStopReason::MaxToolCallsReached { limit: 1 }
    );
    assert!(registry.calls().is_empty());
}

#[test]
fn max_total_tool_calls_is_enforced() {
    let mut input = AgentLoopInput::new("total");
    input.config.max_total_tool_calls = 1;
    let mut model = ScriptedModel::new(vec![
        tool_step(ToolCall::new("call-1", "lookup", "{}")),
        tool_step(ToolCall::new("call-2", "lookup", "{}")),
    ]);
    let registry = FakeRegistry::new(
        vec![read_only_tool("lookup")],
        vec![ToolExecutionResult::success("call-1", "lookup", "ok")],
    );

    let output = output_for(input, &mut model, &registry, CancellationToken::new());

    assert_eq!(
        output.stop_reason,
        LoopStopReason::MaxToolCallsReached { limit: 1 }
    );
    assert_eq!(registry.calls().len(), 1);
}

#[test]
fn unknown_tool_stops_without_execution() {
    let mut model = ScriptedModel::new(vec![tool_step(ToolCall::new("call-1", "missing", "{}"))]);
    let registry = FakeRegistry::new(Vec::new(), Vec::new());

    let output = output_for(
        AgentLoopInput::new("unknown"),
        &mut model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(
        output.stop_reason,
        LoopStopReason::UnsupportedTool {
            name: "missing".to_string()
        }
    );
    assert!(registry.calls().is_empty());
}

#[test]
fn invalid_tool_arguments_become_tool_result_and_model_can_recover() {
    let mut model = ScriptedModel::new(vec![
        tool_step(ToolCall::new("call-1", "lookup", "{bad json")),
        text_step("recovered"),
    ]);
    let registry = FakeRegistry::new(vec![read_only_tool("lookup")], Vec::new());

    let output = output_for(
        AgentLoopInput::new("bad args"),
        &mut model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert_eq!(output.final_text, "recovered");
    assert!(registry.calls().is_empty());
    assert!(model.requests[1]
        .messages
        .iter()
        .any(|m| has_tool_result(&m.content, "call-1")));
}

#[test]
fn schema_invalid_tool_arguments_become_tool_result_and_model_can_recover() {
    let mut definition = read_only_tool("lookup");
    definition.input_schema_json =
        r#"{"type":"object","required":["query"],"properties":{"query":{"type":"string"}}}"#
            .to_string();
    let mut model = ScriptedModel::new(vec![
        tool_step(ToolCall::new("call-1", "lookup", "{}")),
        text_step("recovered"),
    ]);
    let registry = FakeRegistry::new(vec![definition], Vec::new());

    let output = output_for(
        AgentLoopInput::new("bad schema args"),
        &mut model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert_eq!(output.final_text, "recovered");
    assert!(registry.calls().is_empty());
    assert!(model.requests[1]
        .messages
        .iter()
        .any(|message| has_tool_result(&message.content, "call-1")));
}

#[test]
fn tool_result_is_bounded_before_follow_up_model_step() {
    let mut definition = read_only_tool("lookup");
    definition.output_budget.max_chars = 4;
    let mut model = ScriptedModel::new(vec![
        tool_step(ToolCall::new("call-1", "lookup", "{}")),
        text_step("done"),
    ]);
    let registry = FakeRegistry::new(
        vec![definition],
        vec![ToolExecutionResult::success("call-1", "lookup", "abcdefgh")],
    );

    let output = output_for(
        AgentLoopInput::new("bounded output"),
        &mut model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert!(model.requests[1].messages.iter().any(|message| {
        message.content.iter().any(|block| {
            matches!(
                block,
                ContentBlock::ToolResult { id, content }
                    if id == "call-1" && content == "abcd"
            )
        })
    }));
}

#[test]
fn confirmation_tool_is_not_executed() {
    let mut model = ScriptedModel::new(vec![tool_step(ToolCall::new("call-1", "write", "{}"))]);
    let registry = FakeRegistry::new(vec![confirmation_tool("write")], Vec::new());

    let output = output_for(
        AgentLoopInput::new("write"),
        &mut model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(
        output.stop_reason,
        LoopStopReason::ConfirmationRequired {
            tool_name: "write".to_string(),
            call_id: "call-1".to_string()
        }
    );
    assert!(registry.calls().is_empty());
}

#[test]
fn cancellation_before_model_step_returns_canceled() {
    let cancel = CancellationToken::new();
    cancel.cancel();
    let mut model = ScriptedModel::new(vec![text_step("unused")]);
    let registry = FakeRegistry::new(Vec::new(), Vec::new());

    let output = output_for(AgentLoopInput::new("stop"), &mut model, &registry, cancel);

    assert_eq!(output.stop_reason, LoopStopReason::Canceled);
    assert!(model.requests.is_empty());
}

#[test]
fn cancellation_during_model_step_returns_canceled() {
    let mut model = ScriptedModel::new(vec![Err(ModelStepFailure::Canceled)]);
    let registry = FakeRegistry::new(Vec::new(), Vec::new());

    let output = output_for(
        AgentLoopInput::new("stop during step"),
        &mut model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::Canceled);
    assert_eq!(model.requests.len(), 1);
}

#[test]
fn provider_and_tool_errors_are_distinguishable() {
    let mut provider_model = ScriptedModel::new(vec![Err(ModelStepFailure::ProviderError {
        code: "AiProviderFailed".to_string(),
        message: "provider failed".to_string(),
        recoverable: true,
    })]);
    let registry = FakeRegistry::new(vec![read_only_tool("lookup")], Vec::new());
    let provider = output_for(
        AgentLoopInput::new("provider"),
        &mut provider_model,
        &registry,
        CancellationToken::new(),
    );
    assert!(matches!(
        provider.stop_reason,
        LoopStopReason::ProviderError { .. }
    ));

    let mut input = AgentLoopInput::new("tool");
    input.config.stop_on_tool_error = true;
    let mut tool_model =
        ScriptedModel::new(vec![tool_step(ToolCall::new("call-1", "lookup", "{}"))]);
    let tool_registry = FakeRegistry::new(
        vec![read_only_tool("lookup")],
        vec![ToolExecutionResult::error(
            "call-1",
            "lookup",
            "tool failed",
        )],
    );
    let tool = output_for(
        input,
        &mut tool_model,
        &tool_registry,
        CancellationToken::new(),
    );
    assert!(matches!(tool.stop_reason, LoopStopReason::ToolError { .. }));
}
