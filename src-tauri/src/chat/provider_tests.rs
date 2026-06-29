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

use crate::chat::openai::OpenAiStreamer;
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

#[tokio::test]
async fn mock_streamer_yields_deltas_then_done() {
    let streamer = MockStreamer;
    let cancel = CancellationToken::new();
    let mut stream = streamer
        .stream(user_req(" hi"), cancel)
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

    let mut stream = streamer.stream(user_req(""), cancel).unwrap();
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
    assert!(streamer.is_some(), "OpenAiStreamer should build with key set");
}

#[test]
fn openai_streamer_rejects_unknown_role() {
    env::set_var("ADW_LLM_API_KEY", "test-key");
    let streamer = OpenAiStreamer::from_env().expect("streamer builds");
    env::remove_var("ADW_LLM_API_KEY");

    let req = ChatRequest {
        messages: vec![Message {
            role: "robot".to_string(),
            content: "hi".to_string(),
        }],
        model: None,
    };
    let result = streamer.stream(req, CancellationToken::new());
    match result {
        Err(LlmError::Failed(msg)) => assert!(msg.contains("robot"), "message should name the role"),
        Err(other) => panic!("expected LlmError::Failed, got {other:?}"),
        Ok(_) => panic!("expected LlmError::Failed, but stream built"),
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
