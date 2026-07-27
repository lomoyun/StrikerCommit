use std::sync::atomic::{AtomicUsize, Ordering};

use tokio_util::sync::CancellationToken;

use crate::chat::loop_service::{AgentLoopInput, LoopStopReason};
use crate::chat::loop_test_support::{
    confirmation_tool, excessive_tool_output, has_tool_call, has_tool_result, output_for,
    read_only_tool, text_step, tool_step, FakeRegistry, ScriptedModel,
};
use crate::chat::model::ContentBlock;
use crate::chat::model_event::ModelStepFailure;
use crate::chat::tools::{ToolCall, ToolDefinition, ToolExecutionResult, ToolRegistry};

struct CancelAfterFirstRegistry {
    cancel: CancellationToken,
    calls: AtomicUsize,
}

impl ToolRegistry for CancelAfterFirstRegistry {
    fn list_definitions(&self) -> Vec<ToolDefinition> {
        vec![read_only_tool("lookup")]
    }

    fn execute(&self, call: &ToolCall) -> ToolExecutionResult {
        self.calls.fetch_add(1, Ordering::SeqCst);
        self.cancel.cancel();
        ToolExecutionResult::success(&call.id, &call.name, "done")
    }
}

#[test]
fn model_only_loop_returns_final_answer() {
    let model = ScriptedModel::new(vec![text_step("final answer")]);
    let registry = FakeRegistry::new(Vec::new(), Vec::new());

    let output = output_for(
        AgentLoopInput::new("what changed?"),
        &model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert_eq!(output.final_text, "final answer");
    assert_eq!(model.requests().len(), 1);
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
    let model = ScriptedModel::new(vec![tool_step(call.clone()), text_step("done")]);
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
        &model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert_eq!(output.final_text, "done");
    assert_eq!(output.state.total_tool_calls, 1);
    assert_eq!(registry.calls(), vec![call]);
    assert_eq!(model.requests().len(), 2);
    assert!(output
        .state
        .conversation
        .iter()
        .any(|m| has_tool_call(&m.content, "lookup")));
    assert!(model.requests()[1]
        .messages
        .iter()
        .any(|m| has_tool_result(&m.content, "call-1")));
}

#[test]
fn max_steps_stops_runaway_tool_loop() {
    let mut input = AgentLoopInput::new("loop");
    input.config.max_steps = 1;
    let call = ToolCall::new("call-1", "lookup", "{}");
    let model = ScriptedModel::new(vec![tool_step(call)]);
    let registry = FakeRegistry::new(
        vec![read_only_tool("lookup")],
        vec![ToolExecutionResult::success("call-1", "lookup", "ok")],
    );

    let output = output_for(input, &model, &registry, CancellationToken::new());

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
    let model = ScriptedModel::new(vec![Ok(output)]);
    let registry = FakeRegistry::new(vec![read_only_tool("lookup")], Vec::new());

    let output = output_for(input, &model, &registry, CancellationToken::new());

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
    let model = ScriptedModel::new(vec![
        tool_step(ToolCall::new("call-1", "lookup", "{}")),
        tool_step(ToolCall::new("call-2", "lookup", "{}")),
    ]);
    let registry = FakeRegistry::new(
        vec![read_only_tool("lookup")],
        vec![ToolExecutionResult::success("call-1", "lookup", "ok")],
    );

    let output = output_for(input, &model, &registry, CancellationToken::new());

    assert_eq!(
        output.stop_reason,
        LoopStopReason::MaxToolCallsReached { limit: 1 }
    );
    assert_eq!(registry.calls().len(), 1);
}

#[test]
fn unknown_tool_stops_without_execution() {
    let model = ScriptedModel::new(vec![tool_step(ToolCall::new("call-1", "missing", "{}"))]);
    let registry = FakeRegistry::new(Vec::new(), Vec::new());

    let output = output_for(
        AgentLoopInput::new("unknown"),
        &model,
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
    let model = ScriptedModel::new(vec![
        tool_step(ToolCall::new("call-1", "lookup", "{bad json")),
        text_step("recovered"),
    ]);
    let registry = FakeRegistry::new(vec![read_only_tool("lookup")], Vec::new());

    let output = output_for(
        AgentLoopInput::new("bad args"),
        &model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert_eq!(output.final_text, "recovered");
    assert!(registry.calls().is_empty());
    assert!(model.requests()[1]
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
    let model = ScriptedModel::new(vec![
        tool_step(ToolCall::new("call-1", "lookup", "{}")),
        text_step("recovered"),
    ]);
    let registry = FakeRegistry::new(vec![definition], Vec::new());

    let output = output_for(
        AgentLoopInput::new("bad schema args"),
        &model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert_eq!(output.final_text, "recovered");
    assert!(registry.calls().is_empty());
    assert!(model.requests()[1]
        .messages
        .iter()
        .any(|message| has_tool_result(&message.content, "call-1")));
}

#[test]
fn tool_result_is_bounded_before_follow_up_model_step() {
    let mut definition = read_only_tool("lookup");
    definition.output_budget.max_chars = 4;
    let model = ScriptedModel::new(vec![
        tool_step(ToolCall::new("call-1", "lookup", "{}")),
        text_step("done"),
    ]);
    let registry = FakeRegistry::new(
        vec![definition],
        vec![ToolExecutionResult::success("call-1", "lookup", "abcdefgh")],
    );

    let output = output_for(
        AgentLoopInput::new("bounded output"),
        &model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert!(model.requests()[1].messages.iter().any(|message| {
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
    let model = ScriptedModel::new(vec![tool_step(ToolCall::new("call-1", "write", "{}"))]);
    let registry = FakeRegistry::new(vec![confirmation_tool("write")], Vec::new());

    let output = output_for(
        AgentLoopInput::new("write"),
        &model,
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
    let model = ScriptedModel::new(vec![text_step("unused")]);
    let registry = FakeRegistry::new(Vec::new(), Vec::new());

    let output = output_for(AgentLoopInput::new("stop"), &model, &registry, cancel);

    assert_eq!(output.stop_reason, LoopStopReason::Canceled);
    assert!(model.requests().is_empty());
}

#[test]
fn cancellation_between_tool_calls_prevents_subsequent_execution() {
    let cancel = CancellationToken::new();
    let registry = CancelAfterFirstRegistry {
        cancel: cancel.clone(),
        calls: AtomicUsize::new(0),
    };
    let model = ScriptedModel::new(vec![Ok(excessive_tool_output(vec![
        ToolCall::new("call-1", "lookup", "{}"),
        ToolCall::new("call-2", "lookup", "{}"),
    ]))]);

    let output = output_for(AgentLoopInput::new("stop tools"), &model, &registry, cancel);

    assert_eq!(output.stop_reason, LoopStopReason::Canceled);
    assert_eq!(registry.calls.load(Ordering::SeqCst), 1);
}

#[test]
fn cancellation_during_model_step_returns_canceled() {
    let model = ScriptedModel::new(vec![Err(ModelStepFailure::Canceled)]);
    let registry = FakeRegistry::new(Vec::new(), Vec::new());

    let output = output_for(
        AgentLoopInput::new("stop during step"),
        &model,
        &registry,
        CancellationToken::new(),
    );

    assert_eq!(output.stop_reason, LoopStopReason::Canceled);
    assert_eq!(model.requests().len(), 1);
}
