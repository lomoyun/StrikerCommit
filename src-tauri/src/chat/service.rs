// Conversation state + streaming accumulation + cancellation glue.
//
// This module wires the `LlmStreamer` trait to the Tauri `Channel`: it runs
// the stream, forwards every event to the frontend, accumulates the full
// assistant text, and stops early when the user cancels.
//
// PR3 adds SQLite persistence: `ChatContext` bundles the database path +
// session id so the command layer can persist a finished turn (user text +
// assistant reply) and resume a session's history on startup. `run_chat`
// itself stays persistence-free — it returns the accumulated text and the
// caller decides whether to persist — keeping the streaming loop's
// positional-parameter count under the limit and avoiding DB I/O on the
// hot path.
//
// `Conversation` and `DEFAULT_MAX_HISTORY` are PR3 building blocks kept here
// so the harness shape is visible early; they are exercised by tests below.
#![allow(dead_code)]

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use futures::StreamExt;
use tauri::ipc::Channel;
use tokio_util::sync::CancellationToken;

use crate::chat::model::AgentRequest;
use crate::chat::provider::LlmStreamer;
use crate::chat::types::{ChatOutcome, ChatRequest, ChatStreamEvent, Message};
use crate::error::AppError;
use crate::storage::chat_store;

// Conversation history bound. Kept as a named constant (not a magic
// number) and applied by `Conversation::snapshot`.
pub(crate) const DEFAULT_MAX_HISTORY: usize = 20;

/// In-memory conversation history. `snapshot()` bounds history for the
/// next request; SQLite persistence is handled separately by
/// `persist_turn` / `resume_session` so the streaming loop stays pure.
#[derive(Debug, Clone)]
pub struct Conversation {
    messages: Vec<Message>,
    max_history: usize,
}

impl Conversation {
    pub fn new() -> Self {
        Self {
            messages: Vec::new(),
            max_history: DEFAULT_MAX_HISTORY,
        }
    }

    pub fn push_user(&mut self, content: &str) {
        self.messages.push(Message {
            role: "user".to_string(),
            content: content.to_string(),
        });
    }

    /// Append the assistant's completed reply. Called only after a stream
    /// finishes (Done) or after accumulating a Canceled partial — the
    /// caller decides whether to persist partial text.
    pub fn push_assistant(&mut self, content: &str) {
        self.messages.push(Message {
            role: "assistant".to_string(),
            content: content.to_string(),
        });
    }

    /// Return a bounded view of the history for the next request. Keeps
    /// the most recent `max_history` messages.
    pub fn snapshot(&self) -> Vec<Message> {
        if self.messages.len() <= self.max_history {
            self.messages.clone()
        } else {
            self.messages[self.messages.len() - self.max_history..].to_vec()
        }
    }

    pub fn messages(&self) -> &[Message] {
        &self.messages
    }
}

impl Default for Conversation {
    fn default() -> Self {
        Self::new()
    }
}

// --- Generation id ---------------------------------------------------------

// Monotonic counter for generation ids. Avoids `Date::now()` (clock skew)
// and `uuid` (new dependency) per the task's "PR1 不引 uuid" constraint.
static GENERATION_COUNTER: AtomicU64 = AtomicU64::new(0);

/// Allocate a unique generation id for a chat run. Used as the
/// `CancellationToken` key in the command-layer `HashMap`.
pub fn next_generation_id() -> String {
    let n = GENERATION_COUNTER.fetch_add(1, Ordering::SeqCst);
    format!("chat-{n}")
}

// --- Persistence (PR3) -----------------------------------------------------

/// Binds a chat run to a persisted session. `run_chat` stays
/// persistence-free; the command layer uses this context to persist a
/// finished turn (user text + assistant reply) and to resume history.
#[derive(Debug, Clone)]
pub struct ChatContext {
    pub database_path: PathBuf,
    pub session_id: String,
}

impl ChatContext {
    pub fn new(database_path: PathBuf, session_id: String) -> Self {
        Self {
            database_path,
            session_id,
        }
    }
}

/// Persist one finished turn: the user's prompt (already known to the
/// caller) and the assistant's accumulated reply, each as its own row so
/// the history replays as a normal back-and-forth.
///
/// Called by the command layer after `run_chat` returns, for both `Done`
/// and `Canceled` outcomes (partial assistant text is still persisted on
/// cancel so the user does not lose what streamed). Skipped on `Error`
/// since the assistant produced nothing usable.
///
/// `sequence` is driven by the caller so a turn's two rows share a
/// monotonic counter; `next_sequence` derives it from the current row
/// count so callers do not have to track it themselves.
pub fn persist_turn(
    ctx: &ChatContext,
    user_text: &str,
    assistant_text: &str,
) -> Result<(), AppError> {
    let base = next_sequence(&ctx.database_path, &ctx.session_id)?;
    chat_store::append_message(&ctx.database_path, &ctx.session_id, "user", user_text, base)?;
    chat_store::append_message(
        &ctx.database_path,
        &ctx.session_id,
        "assistant",
        assistant_text,
        base + 1,
    )?;
    Ok(())
}

/// Resume a session's history from SQLite into `Message`s ready for the
/// next `ChatRequest`. Returns an empty vec for an unknown session so
/// the caller can start a fresh conversation without special-casing.
pub fn resume_session(database_path: &Path, session_id: &str) -> Result<Vec<Message>, AppError> {
    let rows = chat_store::list_messages(database_path, session_id)?;
    Ok(rows
        .into_iter()
        .map(|row| Message {
            role: row.role,
            content: row.content,
        })
        .collect())
}

/// Next sequence number for a session (current max + 1, or 0 for a new
/// session). Kept here so `persist_turn` can drive its own counter
/// without the caller threading state through.
fn next_sequence(database_path: &Path, session_id: &str) -> Result<i64, AppError> {
    let messages = chat_store::list_messages(database_path, session_id)?;
    Ok(messages.last().map(|row| row.sequence + 1).unwrap_or(0))
}

/// Derive a session title from the first user turn. Bounded so the
/// `chat_sessions.title` column stays readable in history lists; the
/// full prompt is always available from `list_messages`.
pub fn derive_title(user_text: &str) -> String {
    let trimmed = user_text.trim();
    const MAX_TITLE: usize = 60;
    if trimmed.len() <= MAX_TITLE {
        return trimmed.to_string();
    }
    // Cut on a char boundary to avoid panicking inside a UTF-8 sequence.
    let boundary = trimmed
        .char_indices()
        .take(MAX_TITLE)
        .last()
        .map(|(idx, _)| idx)
        .unwrap_or(MAX_TITLE);
    format!("{}…", &trimmed[..boundary])
}

// --- Stream runner ---------------------------------------------------------

/// Bundles the frontend delivery channel and the cancellation token so
/// `run_chat` stays under the positional-parameter limit. Both fields are
/// owned by the command layer; `run_chat` borrows them for one run.
pub struct ChatSink {
    pub on_event: Channel<ChatStreamEvent>,
    pub cancel: CancellationToken,
}

/// Run a chat stream end-to-end:
/// 1. Ask the streamer for a `BoxStream<ChatStreamEvent>`.
/// 2. Forward every event to `sink.on_event` (the frontend `Channel`).
/// 3. Accumulate assistant text from `Delta` events.
/// 4. Stop early on terminal events (`Done` / `Canceled` / `Error`). The
///    streamer also watches `sink.cancel` so it can release promptly.
///
/// Returns a `ChatOutcome` so the command layer can decide precisely
/// whether to persist: `Done` and `Canceled` (with partial text) persist;
/// `Error` does not, even if some deltas landed before the error arrived.
/// Stream-build errors are forwarded on the channel as `Error` events and
/// mapped to `ChatOutcome::Error` here.
pub async fn run_chat(
    req: ChatRequest,
    streamer: &dyn LlmStreamer,
    sink: &ChatSink,
) -> ChatOutcome {
    let agent_req = match AgentRequest::try_from(req) {
        Ok(request) => request,
        Err(err) => {
            let _ = sink.on_event.send(err.to_event());
            return ChatOutcome::Error;
        }
    };
    let mut stream = match streamer.stream(agent_req, sink.cancel.clone()) {
        Ok(s) => s,
        Err(err) => {
            let _ = sink.on_event.send(err.to_event());
            return ChatOutcome::Error;
        }
    };

    let mut full = String::new();
    while let Some(event) = stream.next().await {
        if let ChatStreamEvent::Delta { text } = &event {
            full.push_str(text);
        }
        let _ = sink.on_event.send(event.clone());

        match &event {
            ChatStreamEvent::Done { .. } => return ChatOutcome::Done { full_text: full },
            ChatStreamEvent::Canceled => return ChatOutcome::Canceled { partial: full },
            ChatStreamEvent::Error { .. } => return ChatOutcome::Error,
            _ => {}
        }
    }

    // Stream ended without a terminal event (provider misbehaviour). Treat
    // the accumulated text as a Done so the UI still gets something and the
    // turn can be persisted when non-empty.
    ChatOutcome::Done { full_text: full }
}
