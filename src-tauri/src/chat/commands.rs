// Tauri command surface for the chat harness.
//
// `start_chat` registers cancellation state, spawns the stream into a
// background task, then returns the generation id immediately so the
// frontend can cancel while tokens are still streaming. The task owns the
// `Channel` lifetime and cleans up the registry when it finishes.
//
// PR3 adds SQLite persistence: `start_chat` opens a `chat_session` row,
// runs the stream, and persists the user + assistant turn when it
// finishes (Done/Canceled; Error is skipped). The session id is allocated
// internally and not yet returned to the frontend (PR2 keeps returning
// the generation id for cancellation) — `list_chat_sessions` /
// `get_chat_session` expose history so a future frontend can resume.
//
// State is a `std::sync::Mutex<HashMap<String, CancellationToken>>`. The
// critical sections are tiny (insert / remove / get), so a sync mutex is
// fine and lets the `cancel_chat` command stay synchronous.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

use tauri::ipc::Channel;
use tauri::{Manager, State};
use tokio_util::sync::CancellationToken;

use crate::chat::adw_tools::{AdwToolRegistry, ToolScope};
use crate::chat::provider;
use crate::chat::service::{self, AgentServiceRuntime, ChatContext};
use crate::chat::tools::{EmptyToolRegistry, ToolRegistry};
use crate::chat::types::{AgentContextInput, ChatOutcome, ChatRequest, ChatStreamEvent};
use crate::error::AppError;
use crate::storage::chat_store::{self, ChatSessionRow};

/// Shared map of generation id -> cancellation token. Registered in
/// `lib.rs` via `app.manage`.
pub type ChatCancelRegistry = Mutex<HashMap<String, CancellationToken>>;

pub fn new_registry() -> ChatCancelRegistry {
    Mutex::new(HashMap::new())
}

/// Start a streaming chat. Streams `ChatStreamEvent`s to `on_event` until
/// the stream completes, is cancelled, or errors. Returns the generation
/// id immediately so the frontend can call `cancel_chat` while the stream
/// is still open.
///
/// The stream runs in a spawned tokio task: `start_chat` registers the
/// cancel token, spawns the task (which owns the `Channel` and the
/// streamer), and returns the generation id right away. The task cleans
/// the registry up when it finishes.
///
/// PR3: a `chat_sessions` row is created up front and the finished turn
/// (user prompt + assistant reply) is persisted on Done/Canceled. Errors
/// skip persistence so a failed stream does not leave a dangling turn.
/// The session id is allocated internally; a future frontend can list
/// sessions via `list_chat_sessions` to resume history.
#[tauri::command]
pub async fn start_chat(
    app: tauri::AppHandle,
    req: ChatRequest,
    on_event: Channel<ChatStreamEvent>,
    state: State<'_, ChatCancelRegistry>,
) -> Result<String, AppError> {
    let tools = select_tool_registry(req.agent_context.as_ref(), &app)?;
    let model_provider = provider::select_model_provider();
    let gen_id = service::next_generation_id();
    let cancel = CancellationToken::new();
    insert_token(&state, &gen_id, cancel.clone());
    let (database_path, session_id, user_text) = match prepare_session(&app, &req) {
        Ok(triple) => triple,
        // Persistence is best-effort: if the database is unavailable
        // we still run the stream so local-first chat works. The
        // turn simply is not persisted.
        Err(_) => (None, String::new(), String::new()),
    };

    // Spawn the stream so the command can return the generation id before
    // the stream finishes — the frontend needs the id to cancel mid-stream.
    // The task owns the `Channel`, model provider, scoped registry, and cancel
    // token clone. The original token stays in the registry for `cancel_chat`.
    let app_handle = app.clone();
    let registry_id = gen_id.clone();
    tauri::async_runtime::spawn(async move {
        let sink = service::ChatSink { on_event, cancel };
        // The Runtime returns a `ChatOutcome`; terminal failures arrive as
        // `ChatStreamEvent::Error` over the channel. The outcome tells us
        // precisely whether to persist:
        //   - `Done` (non-empty)         -> persist user + assistant
        //   - `Canceled` (non-empty)     -> persist user + partial assistant
        //   - `Done`/`Canceled` empty   -> skip (no assistant text)
        //   - `Error`                    -> skip, even if deltas landed first
        let outcome = service::run_agent(
            req,
            AgentServiceRuntime {
                provider: model_provider.as_ref(),
                tools: tools.as_ref(),
                sink: &sink,
            },
        )
        .await;

        if let (Some(path), sid) = (database_path.as_ref(), session_id.as_str()) {
            if !sid.is_empty() && !user_text.is_empty() {
                if let Some(assistant_text) = persistable_text(&outcome) {
                    let ctx = ChatContext::new(path.clone(), sid.to_string());
                    // Best-effort: a persistence failure must not turn a
                    // successful stream into a command error.
                    let _ = service::persist_turn(&ctx, &user_text, &assistant_text);
                }
            }
        }

        // Clean the registry entry now the task is done. Use the app handle
        // to fetch the shared state: `State<'_, T>` borrows the command's
        // lifetime and can't move into a 'static task, but `AppHandle` is
        // owned + cloneable and `try_state` resolves the same managed state.
        if let Some(registry) = app_handle.try_state::<ChatCancelRegistry>() {
            remove_token(&registry, &registry_id);
        }
    });

    Ok(gen_id)
}

/// Return the assistant text worth persisting for a given outcome, or
/// `None` when the turn should be skipped. `Error` is never persisted even
/// if some deltas arrived before the error, so a flaky provider does not
/// leave a dangling half-reply in history.
fn persistable_text(outcome: &ChatOutcome) -> Option<String> {
    match outcome {
        ChatOutcome::Done { full_text } if !full_text.is_empty() => Some(full_text.clone()),
        ChatOutcome::Canceled { partial } if !partial.is_empty() => Some(partial.clone()),
        _ => None,
    }
}

/// Cancel an in-flight chat by generation id. No-op if the id is unknown
/// (e.g. already finished).
#[tauri::command]
pub fn cancel_chat(
    generation_id: String,
    state: State<'_, ChatCancelRegistry>,
) -> Result<(), AppError> {
    let map = state.lock().map_err(lock_poisoned)?;
    if let Some(token) = map.get(&generation_id) {
        token.cancel();
    }
    Ok(())
}

/// List all persisted chat sessions, newest first. Lets a future
/// frontend render a history list and resume a session.
#[tauri::command]
pub fn list_chat_sessions(app: tauri::AppHandle) -> Result<Vec<ChatSessionRow>, AppError> {
    let path = database_path(&app)?;
    chat_store::list_sessions(&path)
}

/// Get one session's ordered messages. Returns an empty vec for an
/// unknown session id so the UI can render an empty history without
/// special-casing missing rows.
#[tauri::command]
pub fn get_chat_session(
    app: tauri::AppHandle,
    session_id: String,
) -> Result<Vec<ChatMessageRow>, AppError> {
    let path = database_path(&app)?;
    chat_store::list_messages(&path, &session_id)
}

/// Re-export of the message row shape returned over IPC. Mirrors the
/// Rust `chat_store::ChatMessageRow` so the contracts file can name one
/// type across the boundary.
pub type ChatMessageRow = crate::storage::chat_store::ChatMessageRow;

/// Prepare a chat session row and capture the user prompt for later
/// persistence. Returns `None` for the path if the database is
/// unavailable so `start_chat` can degrade to a non-persisted stream.
fn prepare_session(
    app: &tauri::AppHandle,
    req: &ChatRequest,
) -> Result<(Option<PathBuf>, String, String), AppError> {
    let path = database_path(app)?;
    let user_text = last_user_text(req);
    let title = service::derive_title(&user_text);
    let session = chat_store::create_session(&path, &title)?;
    Ok((Some(path), session.id, user_text))
}

/// Extract the most recent user message text for persistence. Falls back
/// to an empty string when there is no user turn (the mock streamer then
/// yields an empty `Done`).
fn last_user_text(req: &ChatRequest) -> String {
    req.messages
        .iter()
        .rev()
        .find(|message| message.role == "user")
        .map(|message| message.content.clone())
        .unwrap_or_default()
}

fn select_tool_registry(
    context: Option<&AgentContextInput>,
    app: &tauri::AppHandle,
) -> Result<Box<dyn ToolRegistry>, AppError> {
    let Some(context) = context else {
        return Ok(Box::new(EmptyToolRegistry));
    };
    let scope = ToolScope::new(
        context.repository_path.clone().map(PathBuf::from),
        database_path(app)?,
        context.review_session_id.clone(),
        context.turn_id.clone(),
    )?;
    Ok(Box::new(AdwToolRegistry::new(scope)))
}

fn database_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    app.path()
        .app_data_dir()
        .map(|path| path.join("adw.sqlite"))
        .map_err(|error| AppError::storage("Local task storage is unavailable", error.to_string()))
}

fn insert_token(state: &State<'_, ChatCancelRegistry>, id: &str, token: CancellationToken) {
    if let Ok(mut map) = state.lock() {
        map.insert(id.to_string(), token);
    }
}

fn remove_token(state: &State<'_, ChatCancelRegistry>, id: &str) {
    if let Ok(mut map) = state.lock() {
        map.remove(id);
    }
}

fn lock_poisoned<T>(_error: std::sync::PoisonError<T>) -> AppError {
    AppError::validation(
        "Chat cancel registry is unavailable",
        "the chat cancellation state mutex was poisoned",
    )
}
