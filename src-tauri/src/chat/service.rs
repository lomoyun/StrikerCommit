// Conversation state, persistence helpers, and the Tauri compatibility sink.
//
// `run_agent` projects the unified Agent Runtime onto the existing five chat
// events and returns a persistence-oriented `ChatOutcome`. `run_chat` remains
// only as a thin text-only delegating wrapper for focused tests and callers.
// Persistence stays at the command boundary, outside the streaming hot path.
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use tauri::ipc::Channel;
use tokio_util::sync::CancellationToken;

use crate::chat::loop_service::{
    run_agent_loop, AgentLoopInput, AgentLoopRuntime, LoopEventSink, LoopStopReason,
};
use crate::chat::loop_types::LoopConfig;
use crate::chat::model::AgentRequest;
use crate::chat::provider::ModelProvider;
#[cfg(test)]
use crate::chat::tools::EmptyToolRegistry;
use crate::chat::tools::ToolRegistry;
#[cfg(test)]
use crate::chat::types::Message;
use crate::chat::types::{ChatOutcome, ChatRequest, ChatStreamEvent, LlmError};
use crate::error::AppError;
use crate::storage::chat_store;

// Conversation history bound. Kept as a named constant (not a magic
// number) and applied by `Conversation::snapshot`.
#[cfg(test)]
pub(crate) const DEFAULT_MAX_HISTORY: usize = 20;

/// In-memory conversation history. `snapshot()` bounds history for the
/// next request; SQLite persistence is handled separately by
/// `persist_turn` / `resume_session` so the streaming loop stays pure.
#[cfg(test)]
#[derive(Debug, Clone)]
pub struct Conversation {
    messages: Vec<Message>,
    max_history: usize,
}

#[cfg(test)]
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

#[cfg(test)]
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
/// Called by the command layer after `run_agent` returns, for both `Done`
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
#[cfg(test)]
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

// --- Unified Agent Runtime entry ------------------------------------------

pub struct ChatSink {
    pub on_event: Channel<ChatStreamEvent>,
    pub cancel: CancellationToken,
}

impl LoopEventSink for ChatSink {
    fn send(&self, event: ChatStreamEvent) {
        let _ = self.on_event.send(event);
    }

    fn cancellation_token(&self) -> CancellationToken {
        self.cancel.clone()
    }
}

pub struct AgentServiceRuntime<'a> {
    pub provider: &'a dyn ModelProvider,
    pub tools: &'a dyn ToolRegistry,
    pub sink: &'a dyn LoopEventSink,
}

/// Backward-compatible text-chat wrapper. All orchestration delegates to the
/// same Agent Runtime used by tool-enabled production requests.
#[cfg(test)]
pub async fn run_chat(
    request: ChatRequest,
    provider: &dyn ModelProvider,
    sink: &ChatSink,
) -> ChatOutcome {
    run_agent(
        request,
        AgentServiceRuntime {
            provider,
            tools: &EmptyToolRegistry,
            sink,
        },
    )
    .await
}

pub async fn run_agent(request: ChatRequest, runtime: AgentServiceRuntime<'_>) -> ChatOutcome {
    let input = match loop_input(request) {
        Ok(input) => input,
        Err(error) => {
            runtime.sink.send(error.to_event());
            return ChatOutcome::Error;
        }
    };
    let output = run_agent_loop(
        input,
        AgentLoopRuntime {
            provider: runtime.provider,
            tools: runtime.tools,
            cancel: runtime.sink.cancellation_token(),
            sink: Some(runtime.sink),
        },
    )
    .await;
    match output.stop_reason {
        LoopStopReason::FinalAnswer => ChatOutcome::Done {
            full_text: output.final_text,
        },
        LoopStopReason::Canceled => ChatOutcome::Canceled {
            partial: output.final_text,
        },
        _ => ChatOutcome::Error,
    }
}

fn loop_input(request: ChatRequest) -> Result<AgentLoopInput, LlmError> {
    let ChatRequest {
        mut messages,
        model,
        ..
    } = request;
    let user_message = messages
        .pop()
        .ok_or_else(|| LlmError::Failed("chat request must end with a user message".to_string()))?;
    if !user_message.role.eq_ignore_ascii_case("user") {
        return Err(LlmError::Failed(format!(
            "chat request must end with a user message, got {}",
            user_message.role
        )));
    }
    let prior = AgentRequest::try_from(ChatRequest {
        messages,
        model,
        agent_context: None,
    })?;
    Ok(AgentLoopInput {
        user_message: user_message.content,
        session_id: prior.metadata.session_id,
        instructions: prior.instructions,
        context: prior.context,
        conversation: prior.messages,
        config: LoopConfig::default(),
        model: prior.config.model,
    })
}
