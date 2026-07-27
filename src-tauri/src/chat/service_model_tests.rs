use std::sync::{Arc, Mutex};

use tauri::ipc::Channel;
use tokio_util::sync::CancellationToken;

use crate::chat::provider::MockStreamer;
use crate::chat::service::{run_chat, ChatSink};
use crate::chat::types::{ChatOutcome, ChatRequest, ChatStreamEvent, Message};

fn recording_channel() -> (Channel<ChatStreamEvent>, Arc<Mutex<Vec<ChatStreamEvent>>>) {
    let captured: Arc<Mutex<Vec<ChatStreamEvent>>> = Arc::new(Mutex::new(Vec::new()));
    let captured_for_closure = captured.clone();
    let channel = Channel::new(move |body| {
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

#[tokio::test]
async fn run_chat_forwards_model_conversion_error_on_channel() {
    let streamer = MockStreamer;
    let (channel, captured) = recording_channel();
    let sink = ChatSink {
        on_event: channel,
        cancel: CancellationToken::new(),
    };
    let req = ChatRequest {
        messages: vec![Message {
            role: "robot".to_string(),
            content: "hi".to_string(),
        }],
        model: None,
        agent_context: None,
    };

    let outcome = run_chat(req, &streamer, &sink).await;

    assert_eq!(outcome, ChatOutcome::Error);
    let events = captured.lock().unwrap().clone();
    assert_eq!(events.len(), 1);
    match &events[0] {
        ChatStreamEvent::Error {
            code,
            message,
            recoverable,
        } => {
            assert_eq!(code, "AiProviderFailed");
            assert!(message.contains("robot"));
            assert!(*recoverable);
        }
        other => panic!("expected Error, got {other:?}"),
    }
}

#[test]
fn chat_request_accepts_optional_camel_case_agent_context() {
    let request: ChatRequest = serde_json::from_value(serde_json::json!({
        "messages": [{ "role": "user", "content": "review this" }],
        "agentContext": {
            "repositoryPath": "C:/repo",
            "reviewSessionId": "session-1",
            "turnId": "turn-2"
        }
    }))
    .expect("request deserializes");
    let context = request.agent_context.expect("agent context");
    assert_eq!(context.repository_path.as_deref(), Some("C:/repo"));
    assert_eq!(context.review_session_id.as_deref(), Some("session-1"));
    assert_eq!(context.turn_id.as_deref(), Some("turn-2"));
}

#[test]
fn chat_request_remains_compatible_without_agent_context() {
    let request: ChatRequest = serde_json::from_value(serde_json::json!({
        "messages": [{ "role": "user", "content": "hello" }]
    }))
    .expect("legacy request deserializes");
    assert!(request.agent_context.is_none());
}
