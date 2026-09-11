use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use tauri::ipc::Channel;
use tokio_util::sync::CancellationToken;

use crate::agent::runtime::AgentWorkspaceRuntime;
use crate::agent::system_run_events::{
    append_assistant_message, append_user_message, fail_system_run, send_terminal_status,
};
use crate::chat::adw_tools::{AdwToolRegistry, ToolScope};
use crate::chat::loop_service::LoopEventSink;
use crate::chat::provider;
use crate::chat::service::{self, AgentServiceRuntime};
use crate::chat::types::{ChatOutcome, ChatRequest, ChatStreamEvent, Message};
use crate::error::AppError;
use crate::models::{AgentMessageRole, AgentRun, AgentRunEvent, AgentRunLimits, AgentRunStatus};
use crate::storage::agent_conversation_store::get_conversation_detail;
use crate::storage::agent_execution_store::{create_run, update_run_status};
use crate::storage::agent_handoff_store::finish_handoff_for_run;

const DEFAULT_TIMEOUT_MS: u64 = 120_000;
const DEFAULT_OUTPUT_CHARS: usize = 64_000;

pub async fn start_system_run(
    database_path: PathBuf,
    conversation_id: String,
    message: String,
    limits: Option<AgentRunLimits>,
    on_event: Channel<AgentRunEvent>,
    runtime: Arc<AgentWorkspaceRuntime>,
) -> Result<AgentRun, AppError> {
    let detail = get_conversation_detail(&database_path, &conversation_id)?;
    let limits = limits.unwrap_or(AgentRunLimits {
        timeout_ms: DEFAULT_TIMEOUT_MS,
        max_output_chars: DEFAULT_OUTPUT_CHARS,
    });
    let run = create_run(&database_path, &conversation_id, &message, limits)?;
    append_user_message(&database_path, &run, &message)?;
    let running = update_run_status(&database_path, &run.id, AgentRunStatus::Running, None)?;
    let cancel = CancellationToken::new();
    runtime.register_cancel(&run.id, cancel.clone())?;
    let request = build_request(detail, message);
    let sink = WorkspaceSink {
        channel: on_event.clone(),
        run_id: run.id.clone(),
        conversation_id,
        cancel,
    };
    tauri::async_runtime::spawn(run_in_background(
        database_path,
        running.clone(),
        request,
        sink,
        on_event,
        runtime,
    ));
    Ok(running)
}

struct WorkspaceSink {
    channel: Channel<AgentRunEvent>,
    run_id: String,
    conversation_id: String,
    cancel: CancellationToken,
}

impl LoopEventSink for WorkspaceSink {
    fn send(&self, event: ChatStreamEvent) {
        let projected = match event {
            ChatStreamEvent::Delta { text } => Some(AgentRunEvent::MessageDelta {
                run_id: self.run_id.clone(),
                conversation_id: self.conversation_id.clone(),
                text,
            }),
            ChatStreamEvent::Error {
                code,
                message,
                recoverable,
            } => Some(AgentRunEvent::Error {
                run_id: Some(self.run_id.clone()),
                code,
                message,
                recoverable,
            }),
            _ => None,
        };
        if let Some(event) = projected {
            let _ = self.channel.send(event);
        }
    }

    fn cancellation_token(&self) -> CancellationToken {
        self.cancel.clone()
    }
}

async fn run_in_background(
    database_path: PathBuf,
    run: AgentRun,
    request: ChatRequest,
    sink: WorkspaceSink,
    on_event: Channel<AgentRunEvent>,
    runtime: Arc<AgentWorkspaceRuntime>,
) {
    let provider = provider::select_model_provider();
    let tools = build_tools(&database_path, &run).ok();
    let Some(tools) = tools else {
        emit_setup_error(&on_event, &run);
        runtime.finish(&run.id);
        return;
    };
    let execution = service::run_agent(
        request,
        AgentServiceRuntime {
            provider: provider.as_ref(),
            tools: &tools,
            sink: &sink,
        },
    );
    match tokio::time::timeout(Duration::from_millis(run.limits.timeout_ms), execution).await {
        Ok(outcome) => persist_outcome(&database_path, &run, outcome, &on_event),
        Err(_) => {
            sink.cancel.cancel();
            fail_system_run(
                &database_path,
                &run,
                "AgentTimeout",
                "Agent run timed out",
                &on_event,
            );
        }
    }
    runtime.finish(&run.id);
}

fn build_tools(database_path: &Path, run: &AgentRun) -> Result<AdwToolRegistry, AppError> {
    let detail = get_conversation_detail(database_path, &run.conversation_id)?;
    let scope = ToolScope::new(
        Some(PathBuf::from(detail.conversation.repository_path)),
        database_path.to_path_buf(),
        None,
        None,
    )?;
    Ok(AdwToolRegistry::new(scope))
}

fn build_request(
    detail: crate::models::AgentConversationDetail,
    user_message: String,
) -> ChatRequest {
    let mut messages = detail
        .messages
        .into_iter()
        .map(|item| Message {
            role: role_name(&item.role).into(),
            content: item.content,
        })
        .collect::<Vec<_>>();
    messages.push(Message {
        role: "user".into(),
        content: user_message,
    });
    ChatRequest {
        messages,
        model: None,
        agent_context: None,
    }
}

fn persist_outcome(
    database_path: &Path,
    run: &AgentRun,
    outcome: ChatOutcome,
    channel: &Channel<AgentRunEvent>,
) {
    match outcome {
        ChatOutcome::Done { full_text } => {
            if full_text.len() > run.limits.max_output_chars {
                fail_system_run(
                    database_path,
                    run,
                    "AgentOutputLimit",
                    "Agent output exceeded the configured limit",
                    channel,
                );
                return;
            }
            let _ = append_assistant_message(database_path, run, &full_text);
            if let Ok(completed) = update_run_status(
                database_path,
                &run.id,
                AgentRunStatus::Completed,
                Some(&full_text),
            ) {
                let _ = finish_handoff_for_run(
                    database_path,
                    &run.id,
                    crate::models::AgentHandoffStatus::Completed,
                    Some(&full_text),
                );
                let _ = channel.send(AgentRunEvent::Completed {
                    run: completed,
                    full_text,
                });
            }
        }
        ChatOutcome::Canceled { partial } => {
            if !partial.is_empty() {
                let _ = append_assistant_message(database_path, run, &partial);
            }
            send_terminal_status(database_path, run, AgentRunStatus::Canceled, channel);
            let _ = finish_handoff_for_run(
                database_path,
                &run.id,
                crate::models::AgentHandoffStatus::Canceled,
                None,
            );
        }
        ChatOutcome::Error => {
            send_terminal_status(database_path, run, AgentRunStatus::Failed, channel);
            let _ = finish_handoff_for_run(
                database_path,
                &run.id,
                crate::models::AgentHandoffStatus::Failed,
                None,
            );
        }
    }
}

fn emit_setup_error(channel: &Channel<AgentRunEvent>, run: &AgentRun) {
    let _ = channel.send(AgentRunEvent::Error {
        run_id: Some(run.id.clone()),
        code: "AgentSetup".into(),
        message: "Agent context could not be prepared".into(),
        recoverable: true,
    });
}

fn role_name(role: &AgentMessageRole) -> &'static str {
    match role {
        AgentMessageRole::User => "user",
        AgentMessageRole::Assistant | AgentMessageRole::Agent => "assistant",
        AgentMessageRole::System => "system",
    }
}
