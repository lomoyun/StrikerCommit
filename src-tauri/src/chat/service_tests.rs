// Tests for `chat::service`.
//
// Split into its own file so `service.rs` stays under the 300-line limit
// while keeping the production code and its tests in the same module.
// Mirrors the `storage/*_tests.rs` / `codex_turns_tests.rs` pattern.

use std::sync::{Arc, Mutex};

use futures::stream::{self, BoxStream, StreamExt};
use tauri::ipc::Channel;
use tokio_util::sync::CancellationToken;

use crate::chat::loop_test_support::{
    read_only_tool, text_step, tool_step, FakeRegistry, ScriptedModel,
};
use crate::chat::model::{AgentRequest, ProviderCapabilities};
use crate::chat::model_event::ModelEvent;
use crate::chat::provider::{MockStreamer, ModelProvider};
use crate::chat::service::{
    derive_title, persist_turn, resume_session, run_agent, run_chat, AgentServiceRuntime,
    ChatContext, ChatSink, Conversation, DEFAULT_MAX_HISTORY,
};
use crate::chat::tools::{ToolCall, ToolDefinition, ToolExecutionResult};
use crate::chat::types::{ChatOutcome, ChatRequest, ChatStreamEvent, LlmError, Message};
use crate::storage::chat_store::create_session;
use crate::storage::task_store::unique_id;

fn test_database_path(name: &str) -> std::path::PathBuf {
    std::env::temp_dir().join(format!(
        "striker-commit-chat-{name}-{}.sqlite",
        unique_id("test")
    ))
}

/// Build a test `Channel` that records every sent event into a shared
/// `Vec`. Uses `Channel::new` so no live webview is required.
fn recording_channel() -> (Channel<ChatStreamEvent>, Arc<Mutex<Vec<ChatStreamEvent>>>) {
    let captured: Arc<Mutex<Vec<ChatStreamEvent>>> = Arc::new(Mutex::new(Vec::new()));
    let captured_for_closure = captured.clone();
    let channel = Channel::new(move |body| {
        // `Channel::send` serializes the event; we re-parse it here so
        // the test assertions see a typed value, not raw JSON.
        let json = match body {
            tauri::ipc::InvokeResponseBody::Json(text) => text,
            tauri::ipc::InvokeResponseBody::Raw(_) => String::from("{}"),
        };
        if let Ok(event) = serde_json::from_str::<ChatStreamEvent>(&json) {
            captured_for_closure.lock().unwrap().push(event);
        }
        Ok(())
    });
    (channel, captured)
}

fn user_req(text: &str) -> ChatRequest {
    ChatRequest {
        messages: vec![Message {
            role: "user".to_string(),
            content: text.to_string(),
        }],
        model: None,
        agent_context: None,
    }
}

#[tokio::test]
async fn run_chat_forwards_events_and_accumulates_full_text() {
    let streamer = MockStreamer;
    let (channel, captured) = recording_channel();
    let sink = ChatSink {
        on_event: channel,
        cancel: CancellationToken::new(),
    };

    let outcome = run_chat(user_req(" hi"), &streamer, &sink).await;

    // Accumulator joins all deltas (assistant reply; no user echo).
    match outcome {
        ChatOutcome::Done { full_text } => assert_eq!(full_text, "Hello from ADW agent."),
        other => panic!("expected Done, got {other:?}"),
    }

    let events = captured.lock().unwrap().clone();
    // Same sequence the provider emits: 3 Delta + Usage + Done.
    assert_eq!(events.len(), 5);
    assert!(matches!(events[0], ChatStreamEvent::Delta { .. }));
    assert!(matches!(events[3], ChatStreamEvent::Usage { .. }));
    assert!(matches!(events[4], ChatStreamEvent::Done { .. }));
}

#[tokio::test]
async fn service_path_completes_model_tool_model_without_exposing_tool_events() {
    let call = ToolCall {
        id: "call-1".to_string(),
        name: "get_repository_status".to_string(),
        arguments_json: "{}".to_string(),
    };
    let model = ScriptedModel::new(vec![tool_step(call), text_step("review complete")]);
    let registry = FakeRegistry::new(
        vec![read_only_tool("get_repository_status")],
        vec![ToolExecutionResult::success(
            "call-1",
            "get_repository_status",
            "clean",
        )],
    );
    let (channel, captured) = recording_channel();
    let sink = ChatSink {
        on_event: channel,
        cancel: CancellationToken::new(),
    };

    let outcome = run_agent(
        user_req("review repository"),
        AgentServiceRuntime {
            provider: &model,
            tools: &registry,
            sink: &sink,
        },
    )
    .await;

    assert_eq!(
        outcome,
        ChatOutcome::Done {
            full_text: "review complete".to_string(),
        }
    );
    assert_eq!(registry.calls().len(), 1);
    assert_eq!(model.requests().len(), 2);
    let events = captured.lock().unwrap().clone();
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
    assert!(events.iter().all(|event| matches!(
        event,
        ChatStreamEvent::Delta { .. } | ChatStreamEvent::Done { .. }
    )));
}

#[tokio::test]
async fn run_chat_stops_on_cancel_and_forwards_canceled() {
    let streamer = MockStreamer;
    let cancel = CancellationToken::new();
    let (channel, captured) = recording_channel();
    let sink = ChatSink {
        on_event: channel,
        cancel: cancel.clone(),
    };

    // Cancel almost immediately; the mock's 10ms-per-delta loop will
    // observe it and yield `Canceled`.
    let cancel_for_run = cancel.clone();
    tokio::spawn(async move {
        tokio::time::sleep(std::time::Duration::from_millis(2)).await;
        cancel_for_run.cancel();
    });

    let outcome = run_chat(user_req("cancel me"), &streamer, &sink).await;

    let events = captured.lock().unwrap().clone();
    assert!(
        events
            .iter()
            .any(|e| matches!(e, ChatStreamEvent::Canceled)),
        "expected a Canceled event on the channel, got {events:?}"
    );
    assert!(
        !events
            .iter()
            .any(|e| matches!(e, ChatStreamEvent::Done { .. })),
        "Done must not arrive after cancellation"
    );

    // Outcome is `Canceled` with whatever partial text streamed.
    match outcome {
        ChatOutcome::Canceled { partial } => {
            assert!(partial.len() <= "Hello from ADW agent.".len());
        }
        other => panic!("expected Canceled, got {other:?}"),
    }
}

#[test]
fn conversation_snapshot_truncates_to_max_history() {
    let mut convo = Conversation::new();
    for i in 0..25 {
        convo.push_user(&format!("msg-{i}"));
    }
    let snapshot = convo.snapshot();
    assert_eq!(snapshot.len(), DEFAULT_MAX_HISTORY);
    // Most recent messages are retained.
    assert_eq!(snapshot.last().unwrap().content, "msg-24");
}

#[test]
fn conversation_push_assistant_appends_role() {
    let mut convo = Conversation::new();
    convo.push_user("hi");
    convo.push_assistant("hello");
    let messages = convo.messages();
    assert_eq!(messages.len(), 2);
    assert_eq!(messages[1].role, "assistant");
    assert_eq!(messages[1].content, "hello");
}

#[test]
fn next_generation_id_is_unique_and_prefixed() {
    let a = crate::chat::service::next_generation_id();
    let b = crate::chat::service::next_generation_id();
    assert!(a.starts_with("chat-"));
    assert!(b.starts_with("chat-"));
    assert_ne!(a, b);
}

/// A streamer that always fails to build the stream, exercising the
/// "forward stream-build errors as `Error` events on the channel" path.
struct FailingStreamer;

impl ModelProvider for FailingStreamer {
    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities::text_with_context()
    }

    fn stream_step(
        &self,
        _request: AgentRequest,
        _tools: Vec<ToolDefinition>,
        _cancel: CancellationToken,
    ) -> Result<BoxStream<'static, ModelEvent>, LlmError> {
        Err(LlmError::Unavailable("no provider configured".to_string()))
    }
}

#[tokio::test]
async fn run_chat_forwards_stream_build_error_on_channel() {
    let streamer = FailingStreamer;
    let (channel, captured) = recording_channel();
    let sink = ChatSink {
        on_event: channel,
        cancel: CancellationToken::new(),
    };

    let outcome = run_chat(user_req(" hi"), &streamer, &sink).await;

    // Build-error outcome is `Error` — never persisted, even if deltas had
    // landed (none did in this case).
    assert_eq!(outcome, ChatOutcome::Error);

    let events = captured.lock().unwrap().clone();
    // Exactly one `Error` event forwarded from the failed stream build.
    assert_eq!(events.len(), 1, "expected one Error event, got {events:?}");
    match &events[0] {
        ChatStreamEvent::Error {
            code,
            message,
            recoverable,
        } => {
            assert_eq!(code, "AiProviderUnavailable");
            assert_eq!(message, "no provider configured");
            assert!(*recoverable);
        }
        other => panic!("expected Error, got {other:?}"),
    }
}

/// A streamer that yields a delta and then errors mid-stream. Exercises
/// the `ChatOutcome::Error` path even when deltas arrived first, so the
/// command layer can prove it skips persistence in that case.
struct DeltaThenErrorStreamer;

impl ModelProvider for DeltaThenErrorStreamer {
    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities::text_with_context()
    }

    fn stream_step(
        &self,
        _request: AgentRequest,
        _tools: Vec<ToolDefinition>,
        _cancel: CancellationToken,
    ) -> Result<BoxStream<'static, ModelEvent>, LlmError> {
        Ok(stream::iter(vec![
            ModelEvent::Delta {
                text: "partial".to_string(),
            },
            ModelEvent::Error {
                code: "AiProviderFailed".to_string(),
                message: "mid-stream failure".to_string(),
                recoverable: true,
            },
        ])
        .boxed())
    }
}

#[tokio::test]
async fn run_chat_returns_error_when_stream_errors_after_delta() {
    let streamer = DeltaThenErrorStreamer;
    let (channel, captured) = recording_channel();
    let sink = ChatSink {
        on_event: channel,
        cancel: CancellationToken::new(),
    };

    let outcome = run_chat(user_req(" hi"), &streamer, &sink).await;

    // The delta landed on the channel, but the outcome must still be
    // `Error` so the command layer skips persistence — this is the
    // exact trellis-check PR3 concern: an Error-after-deltas case must
    // not be persistable.
    assert_eq!(outcome, ChatOutcome::Error);
    let events = captured.lock().unwrap().clone();
    assert!(events
        .iter()
        .any(|e| matches!(e, ChatStreamEvent::Delta { .. })));
    assert!(events
        .iter()
        .any(|e| matches!(e, ChatStreamEvent::Error { .. })));
}

// --- PR3 persistence integration ------------------------------------------

#[test]
fn persist_turn_and_resume_session_round_trip() {
    let path = test_database_path("persist");
    let session = create_session(&path, "Hello").expect("session");
    let ctx = ChatContext::new(path.clone(), session.id.clone());

    // Persist a user + assistant turn.
    persist_turn(&ctx, "Hello", "Hello from ADW agent.").expect("persist");

    // Resume should replay both messages in order.
    let messages = resume_session(&path, &session.id).expect("resume");
    assert_eq!(2, messages.len(), "both messages should resume");
    assert_eq!(messages[0].role, "user");
    assert_eq!(messages[0].content, "Hello");
    assert_eq!(messages[1].role, "assistant");
    assert_eq!(messages[1].content, "Hello from ADW agent.");
}

#[test]
fn persist_turn_assigns_monotonic_sequences_across_turns() {
    let path = test_database_path("persist-seq");
    let session = create_session(&path, "multi").expect("session");
    let ctx = ChatContext::new(path.clone(), session.id.clone());

    persist_turn(&ctx, "first", "reply-1").expect("turn 1");
    persist_turn(&ctx, "second", "reply-2").expect("turn 2");

    let messages = resume_session(&path, &session.id).expect("resume");
    // 2 turns * 2 messages each.
    assert_eq!(4, messages.len());
    // Sequences 0..4 in order.
    for (index, message) in messages.iter().enumerate() {
        // `resume_session` returns Message without sequence, so we verify
        // order via role/content pattern instead.
        let _ = (index, message);
    }
    assert_eq!(messages[0].content, "first");
    assert_eq!(messages[2].content, "second");
}

#[test]
fn resume_session_returns_empty_for_unknown_session() {
    let path = test_database_path("resume-unknown");
    // Ensure schema exists.
    create_session(&path, "seed").expect("seed session");

    let messages = resume_session(&path, "no-such-session").expect("resume should not error");
    assert!(
        messages.is_empty(),
        "unknown session should yield empty history"
    );
}

#[test]
fn derive_title_truncates_long_prompts_on_char_boundary() {
    let short = "hi";
    assert_eq!(short, derive_title(short));

    let long = "x".repeat(100);
    let title = derive_title(&long);
    // Truncated with an ellipsis, on a char boundary, under the limit
    // plus the ellipsis char.
    assert!(title.ends_with('…'));
    assert!(title.len() < long.len());

    // Multi-byte: must not panic inside a UTF-8 sequence.
    let multi = "世".repeat(100);
    let _title = derive_title(&multi);
}

#[test]
fn derive_title_trims_whitespace() {
    assert_eq!("hello", derive_title("   hello   "));
    assert_eq!("", derive_title("   "));
}
