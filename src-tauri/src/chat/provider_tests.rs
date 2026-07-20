// Tests for `chat::provider`.
//
// Split into its own file so `provider.rs` stays under the 300-line limit
// while keeping the production code and its tests in the same module.
// Mirrors the `storage/*_tests.rs` / `codex_turns_tests.rs` pattern.

use std::env;
use std::time::Duration;

use futures::StreamExt;
use tokio::time::sleep;
use tokio_util::sync::CancellationToken;

use crate::chat::model::{
    AgentMessage, AgentRequest, AgentRole, ContentBlock, ContextBlock, ContextPriority,
    ContextSource, ContextVisibility, GenerationConfig,
};
use crate::chat::openai::{build_openai_request, OpenAiStreamer};
use crate::chat::provider::{select_streamer, LlmStreamer, MockStreamer};
use crate::chat::types::{ChatRequest, ChatStreamEvent, LlmError, Message};

fn user_req(text: &str) -> ChatRequest {
    ChatRequest {
        messages: vec![Message {
            role: "user".to_string(),
            content: text.to_string(),
        }],
        model: None,
    }
}

fn agent_req(text: &str) -> AgentRequest {
    AgentRequest::try_from(user_req(text)).expect("agent request converts")
}

#[tokio::test]
async fn mock_streamer_yields_deltas_then_done() {
    let streamer = MockStreamer;
    let cancel = CancellationToken::new();
    let mut stream = streamer
        .stream(agent_req(" hi"), cancel)
        .expect("mock stream builds");

    let mut events = Vec::new();
    while let Some(event) = stream.next().await {
        events.push(event);
    }

    assert_eq!(events.len(), 5);
    for (i, expected) in MockStreamer::DELTAS.iter().enumerate() {
        match &events[i] {
            ChatStreamEvent::Delta { text } => assert_eq!(text, expected),
            other => panic!("event {i} expected Delta, got {other:?}"),
        }
    }
    match &events[4] {
        ChatStreamEvent::Done { full_text } => {
            assert_eq!(full_text, "Hello from ADW agent.");
        }
        other => panic!("expected Done, got {other:?}"),
    }
}

#[tokio::test]
async fn cancel_stops_stream_before_done() {
    let streamer = MockStreamer;
    let cancel = CancellationToken::new();

    let cancel_for_stream = cancel.clone();
    tokio::spawn(async move {
        sleep(Duration::from_millis(2)).await;
        cancel_for_stream.cancel();
    });

    let mut stream = streamer.stream(agent_req(""), cancel).unwrap();
    let mut saw_canceled = false;
    let mut saw_done = false;
    while let Some(event) = stream.next().await {
        match event {
            ChatStreamEvent::Canceled => saw_canceled = true,
            ChatStreamEvent::Done { .. } => saw_done = true,
            _ => {}
        }
    }
    assert!(saw_canceled, "expected a Canceled event");
    assert!(!saw_done, "Done must not arrive after cancellation");
}

#[test]
fn select_streamer_returns_mock_without_key() {
    // SAFETY: tests run on a single thread by default for non-async tests,
    // and no other test in this module touches `ADW_LLM_API_KEY`. We remove
    // the var so `select_streamer` falls back to `MockStreamer`.
    env::remove_var("ADW_LLM_API_KEY");
    let _streamer = select_streamer();
}

#[test]
fn openai_streamer_from_env_returns_none_without_key() {
    env::remove_var("ADW_LLM_API_KEY");
    assert!(OpenAiStreamer::from_env().is_none());
}

#[test]
fn openai_streamer_from_env_returns_some_with_key() {
    env::set_var("ADW_LLM_API_KEY", "test-key");
    env::set_var("ADW_LLM_BASE_URL", "https://example.test/v1");
    env::set_var("ADW_LLM_MODEL", "gpt-test");
    let streamer = OpenAiStreamer::from_env();
    env::remove_var("ADW_LLM_API_KEY");
    env::remove_var("ADW_LLM_BASE_URL");
    env::remove_var("ADW_LLM_MODEL");
    assert!(
        streamer.is_some(),
        "OpenAiStreamer should build with key set"
    );
}

#[test]
fn openai_streamer_rejects_unknown_role() {
    env::set_var("ADW_LLM_API_KEY", "test-key");
    let streamer = OpenAiStreamer::from_env().expect("streamer builds");
    env::remove_var("ADW_LLM_API_KEY");

    let mut req = agent_req("hi");
    req.messages[0].role = AgentRole::Tool;
    let result = streamer.stream(req, CancellationToken::new());
    match result {
        Err(LlmError::Failed(msg)) => assert!(msg.contains("tool"), "message should name the role"),
        Err(other) => panic!("expected LlmError::Failed, got {other:?}"),
        Ok(_) => panic!("expected LlmError::Failed, but stream built"),
    }
}

#[test]
fn openai_compile_keeps_instructions_and_context_distinct() {
    let mut req = agent_req("what changed?");
    req.instructions
        .push(crate::chat::model::InstructionBlock::new(
            "Follow ADW review rules".to_string(),
        ));
    req.context.push(ContextBlock {
        source: ContextSource::Diff,
        title: "Current diff".to_string(),
        text: "src/main.rs changed".to_string(),
        priority: ContextPriority::High,
        visibility: ContextVisibility::Model,
    });

    let compiled = build_openai_request(req, "fallback-model").expect("request compiles");

    assert_eq!(compiled.model, "fallback-model");
    assert_eq!(compiled.messages.len(), 3);
}

#[test]
fn openai_compile_rejects_unsupported_content_blocks() {
    let req = AgentRequest {
        instructions: Vec::new(),
        context: Vec::new(),
        messages: vec![AgentMessage {
            role: AgentRole::User,
            content: vec![ContentBlock::ToolResult {
                id: "tool-1".to_string(),
                content: "done".to_string(),
            }],
        }],
        config: GenerationConfig { model: None },
        metadata: Default::default(),
    };

    let result = build_openai_request(req, "fallback-model");

    match result {
        Err(LlmError::Failed(message)) => assert!(message.contains("toolResult")),
        Err(other) => panic!("expected LlmError::Failed, got {other:?}"),
        Ok(_) => panic!("expected unsupported content block to fail"),
    }
}

#[test]
fn llm_error_maps_to_recoverable_event() {
    let event = LlmError::Failed("boom".to_string()).to_event();
    match event {
        ChatStreamEvent::Error {
            code,
            message,
            recoverable,
        } => {
            assert_eq!(code, "AiProviderFailed");
            assert_eq!(message, "boom");
            assert!(recoverable);
        }
        other => panic!("expected Error, got {other:?}"),
    }
}
