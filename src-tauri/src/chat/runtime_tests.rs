use tokio_util::sync::CancellationToken;

use crate::chat::loop_service::{run_agent_loop, AgentLoopInput, AgentLoopRuntime, LoopStopReason};
use crate::chat::loop_test_support::{
    output_for, output_for_with_sink, read_only_tool, text_step, tool_step, FakeRegistry,
    RecordingSink, ScriptedModel,
};
use crate::chat::model_event::{ModelStepFailure, ModelStepOutput, TokenUsage};
use crate::chat::provider::{MockStreamer, ModelProvider};
use crate::chat::tools::{ToolCall, ToolExecutionResult};
use crate::chat::types::ChatStreamEvent;

#[test]
fn provider_and_tool_errors_are_distinguishable() {
    let provider_model = ScriptedModel::new(vec![Err(ModelStepFailure::ProviderError {
        code: "AiProviderFailed".to_string(),
        message: "provider failed".to_string(),
        recoverable: true,
    })]);
    let registry = FakeRegistry::new(vec![read_only_tool("lookup")], Vec::new());
    let provider = output_for(
        AgentLoopInput::new("provider"),
        &provider_model,
        &registry,
        CancellationToken::new(),
    );
    assert!(matches!(
        provider.stop_reason,
        LoopStopReason::ProviderError { .. }
    ));

    let mut input = AgentLoopInput::new("tool");
    input.config.stop_on_tool_error = true;
    let tool_model = ScriptedModel::new(vec![tool_step(ToolCall::new("call-1", "lookup", "{}"))]);
    let tool_registry = FakeRegistry::new(
        vec![read_only_tool("lookup")],
        vec![ToolExecutionResult::error(
            "call-1",
            "lookup",
            "tool failed",
        )],
    );
    let tool = output_for(input, &tool_model, &tool_registry, CancellationToken::new());
    assert!(matches!(tool.stop_reason, LoopStopReason::ToolError { .. }));
}

#[test]
fn runtime_aggregates_usage_and_emits_one_terminal_event() {
    let call = ToolCall::new("call-1", "lookup", "{}");
    let first = ModelStepOutput {
        assistant_text: String::new(),
        tool_calls: vec![call],
        usage: Some(TokenUsage {
            input_tokens: 2,
            output_tokens: 1,
        }),
    };
    let second = ModelStepOutput {
        assistant_text: "done".to_string(),
        tool_calls: Vec::new(),
        usage: Some(TokenUsage {
            input_tokens: 3,
            output_tokens: 2,
        }),
    };
    let model = ScriptedModel::new(vec![Ok(first), Ok(second)]);
    let registry = FakeRegistry::new(
        vec![read_only_tool("lookup")],
        vec![ToolExecutionResult::success("call-1", "lookup", "ok")],
    );
    let sink = RecordingSink::default();

    let output = output_for_with_sink(
        AgentLoopInput::new("usage"),
        &model,
        &registry,
        CancellationToken::new(),
        Some(&sink),
    );

    assert_eq!(
        output.usage,
        Some(TokenUsage {
            input_tokens: 5,
            output_tokens: 3,
        })
    );
    assert_eq!(model.definitions()[0][0].name, "lookup");
    let events = sink.events();
    assert_eq!(
        events
            .iter()
            .filter(|event| matches!(
                event,
                ChatStreamEvent::Done { .. }
                    | ChatStreamEvent::Canceled
                    | ChatStreamEvent::Error { .. }
            ))
            .count(),
        1
    );
    assert!(events.iter().any(|event| matches!(
        event,
        ChatStreamEvent::Usage {
            input_tokens: 5,
            output_tokens: 3
        }
    )));
}

#[test]
fn zero_timeout_stops_before_model_request() {
    let mut input = AgentLoopInput::new("timeout");
    input.config.timeout_ms = Some(0);
    let model = ScriptedModel::new(vec![text_step("unused")]);
    let registry = FakeRegistry::new(Vec::new(), Vec::new());
    let sink = RecordingSink::default();

    let output = output_for_with_sink(
        input,
        &model,
        &registry,
        CancellationToken::new(),
        Some(&sink),
    );

    assert_eq!(output.stop_reason, LoopStopReason::Timeout);
    assert!(model.requests().is_empty());
    assert!(matches!(
        sink.events().last(),
        Some(ChatStreamEvent::Error { code, .. }) if code == "AgentTimeout"
    ));
}

#[test]
fn mock_text_chat_runs_through_async_runtime() {
    let provider = MockStreamer;
    assert!(!ModelProvider::capabilities(&provider).tools);
    let registry = FakeRegistry::new(Vec::new(), Vec::new());
    let sink = RecordingSink::default();
    let output = tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .expect("test runtime")
        .block_on(run_agent_loop(
            AgentLoopInput::new("hello"),
            AgentLoopRuntime {
                provider: &provider,
                tools: &registry,
                cancel: CancellationToken::new(),
                sink: Some(&sink),
            },
        ));

    assert_eq!(output.stop_reason, LoopStopReason::FinalAnswer);
    assert_eq!(output.final_text, "Hello from ADW agent.");
    assert!(matches!(
        sink.events().last(),
        Some(ChatStreamEvent::Done { full_text }) if full_text == "Hello from ADW agent."
    ));
}
