// IPC contract types for the chat harness.
//
// These types cross the Tauri boundary and are documented in
// `.trellis/spec/shared/contracts.md`. They must stay in sync with the
// TypeScript mirror added in PR2. Serialization uses camelCase field
// names and a `kind` tag on the event enum, matching the `AppError`
// convention.

use serde::{Deserialize, Serialize};

// --- Streaming events ------------------------------------------------------

/// One streaming event pushed to the frontend over `tauri::ipc::Channel`.
///
/// Serialized as a tagged union (`{"kind":"delta", ...}`) with camelCase
/// field names, matching the `AppError` serialization convention.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ChatStreamEvent {
    /// Incremental assistant text (one token-ish chunk).
    Delta { text: String },
    /// Optional token accounting, emitted once near the end.
    Usage {
        input_tokens: u32,
        output_tokens: u32,
    },
    /// Stream completed; carries the accumulated full text.
    Done { full_text: String },
    /// Recoverable or terminal failure mid-stream. Mirrors `AppError`.
    Error {
        code: String,
        message: String,
        recoverable: bool,
    },
    /// User requested cancellation via `cancel_chat`.
    Canceled,
}

// --- Request / message -----------------------------------------------------

/// A single chat message. Role is a free-form string to keep the MVP
/// provider-agnostic ("user" / "assistant" / "system"); future providers
/// that need structured content can extend `ChatRequest`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub struct Message {
    pub role: String,
    pub content: String,
}

/// Input to `start_chat`. `model` is optional so callers can rely on the
/// provider default; PR4 wires it to `async-openai`.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct AgentContextInput {
    pub repository_path: Option<String>,
    pub review_session_id: Option<String>,
    pub turn_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ChatRequest {
    pub messages: Vec<Message>,
    pub model: Option<String>,
    #[serde(default)]
    pub agent_context: Option<AgentContextInput>,
}

// --- Provider error --------------------------------------------------------

/// Provider-level error for the streaming trait. Mirrors the shape of the
/// existing `summary::provider::ProviderError` so error handling stays
/// consistent across providers.
///
/// PR1's `MockStreamer` never errors; the variants and `to_event` are
/// exercised by unit tests and become live when PR4 adds `OpenAiStreamer`.
#[allow(dead_code)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LlmError {
    Unavailable(String),
    Failed(String),
    Timeout(String),
}

impl LlmError {
    /// Map a provider error to a `ChatStreamEvent::Error` payload. The
    /// caller pushes this onto the channel so the frontend can recover.
    pub fn to_event(&self) -> ChatStreamEvent {
        let (code, message) = match self {
            LlmError::Unavailable(msg) => ("AiProviderUnavailable", msg.clone()),
            LlmError::Failed(msg) => ("AiProviderFailed", msg.clone()),
            LlmError::Timeout(msg) => ("AiProviderTimeout", msg.clone()),
        };
        ChatStreamEvent::Error {
            code: code.to_string(),
            message,
            // All current provider errors are recoverable: the user can
            // retry, change provider config, or continue with mock mode.
            recoverable: true,
        }
    }
}

// --- Run outcome (service -> command, internal) ----------------------------

/// Terminal outcome of a chat run. Used by `service::run_chat` to tell the
/// command layer how the stream ended so persistence can decide precisely:
/// `Done` and `Canceled` (with partial text) persist; `Error` skips.
///
/// This type does NOT cross the IPC boundary — only `ChatStreamEvent` does.
/// It exists so the command layer does not have to infer the outcome from
/// `!full_text.is_empty()`, which would wrongly persist an `Error` outcome
/// that arrived after some deltas.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ChatOutcome {
    /// Stream completed normally with the accumulated assistant text.
    Done { full_text: String },
    /// User cancelled; carries whatever partial text streamed before cancel.
    Canceled { partial: String },
    /// Provider error terminated the stream. Not persisted: the assistant
    /// produced nothing usable, even if some deltas landed before the error.
    Error,
}
