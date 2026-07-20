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
