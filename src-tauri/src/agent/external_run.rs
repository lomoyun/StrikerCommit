use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::Duration;

use tauri::ipc::Channel;
use tokio::sync::broadcast;
use tokio_util::sync::CancellationToken;

use crate::agent::protocol::{
    AgentProtocolEnvelope, AgentProtocolPayload, AgentResumeMessage, AgentResumePack,
};
use crate::agent::run_support::append_run_message;
use crate::agent::runtime::AgentWorkspaceRuntime;
use crate::models::{
    AgentConversationDetail, AgentMessageRole, AgentProcess, AgentProcessStatus, AgentRun,
    AgentRunEvent, AgentRunLimits, AgentRunStatus, AgentTemplate, ProjectAgentBinding,
};
use crate::storage::agent_execution_store::{create_run, update_process_status, update_run_status};
use crate::storage::agent_handoff_store::finish_handoff_for_run;
use crate::storage::task_store::unique_id;

pub struct ExternalRunInput {
    pub database_path: PathBuf,
    pub detail: AgentConversationDetail,
    pub template: AgentTemplate,
    pub binding: ProjectAgentBinding,
    pub message: String,
    pub limits: AgentRunLimits,
    pub on_event: Channel<AgentRunEvent>,
}

pub async fn start_external_run(
    input: ExternalRunInput,
    runtime: Arc<AgentWorkspaceRuntime>,
) -> Result<AgentRun, crate::error::AppError> {
    let ExternalRunInput {
        database_path,
        detail,
        template,
        binding,
        message,
        limits,
        on_event,
    } = input;
    let run = create_run(&database_path, &detail.conversation.id, &message, limits)?;
    append_run_message(&database_path, &run, AgentMessageRole::User, &message)?;
    let receiver = runtime.supervisor.subscribe();
    let process = start_bound_process(&database_path, &run, &template, &binding, &runtime).await?;
    let running = update_run_status(&database_path, &run.id, AgentRunStatus::Running, None)?;
    let cancel = CancellationToken::new();
    runtime.register_cancel(&run.id, cancel.clone())?;
    runtime
        .supervisor
        .send(
            &binding.id,
            AgentProtocolEnvelope::new(
                unique_id("agent-message"),
                AgentProtocolPayload::Run {
                    run_id: run.id.clone(),
                    conversation_id: run.conversation_id.clone(),
                    input: message,
                    resume_pack: Some(build_resume_pack(&detail)),
                },
            ),
        )
        .await?;
    let _ = on_event.send(AgentRunEvent::ProcessStatus { process });
    let _ = on_event.send(AgentRunEvent::RunStatus {
        run: running.clone(),
    });
    tauri::async_runtime::spawn(watch_external_run(
        database_path,
        running.clone(),
        binding.id,
        receiver,
        cancel,
        on_event,
        runtime,
    ));
    Ok(running)
}

async fn start_bound_process(
    database_path: &Path,
    run: &AgentRun,
    template: &AgentTemplate,
    binding: &ProjectAgentBinding,
    runtime: &AgentWorkspaceRuntime,
) -> Result<AgentProcess, crate::error::AppError> {
    let process = match runtime
        .supervisor
        .start(database_path, template, binding)
        .await
    {
        Ok(process) => process,
        Err(error) => {
            let _ = update_run_status(database_path, &run.id, AgentRunStatus::Failed, None);
            return Err(error);
        }
    };
    let _ = update_process_status(
        database_path,
        &process.id,
        AgentProcessStatus::Running,
        None,
    );
    Ok(process)
}

async fn watch_external_run(
    database_path: PathBuf,
    run: AgentRun,
    binding_id: String,
    mut receiver: broadcast::Receiver<AgentProtocolEnvelope>,
    cancel: CancellationToken,
    channel: Channel<AgentRunEvent>,
    runtime: Arc<AgentWorkspaceRuntime>,
) {
    let duration = Duration::from_millis(run.limits.timeout_ms);
    let outcome = tokio::time::timeout(
        duration,
        consume_events(&run, &mut receiver, &cancel, &channel),
    )
    .await;
    let completed = matches!(&outcome, Ok(ExternalOutcome::Completed(_)));
    match outcome {
        Ok(ExternalOutcome::Completed(full_text)) => {
            complete_run(&database_path, &run, full_text, &channel)
        }
        Ok(ExternalOutcome::Canceled) => cancel_run(&database_path, &run, &channel),
        Ok(ExternalOutcome::Failed { code, message }) => {
            fail_run(&database_path, &run, &code, &message, &channel)
        }
        Err(_) => fail_run(
            &database_path,
            &run,
            "AgentTimeout",
            "Agent run timed out",
            &channel,
        ),
    }
    let cancel_message = AgentProtocolEnvelope::new(
        unique_id("agent-message"),
        AgentProtocolPayload::Cancel {
            run_id: run.id.clone(),
        },
    );
    if !completed {
        let _ = runtime.supervisor.send(&binding_id, cancel_message).await;
    }
    runtime.finish(&run.id);
}

async fn consume_events(
    run: &AgentRun,
    receiver: &mut broadcast::Receiver<AgentProtocolEnvelope>,
    cancel: &CancellationToken,
    channel: &Channel<AgentRunEvent>,
) -> ExternalOutcome {
    let mut full_text = String::new();
    loop {
        tokio::select! {
            _ = cancel.cancelled() => return ExternalOutcome::Canceled,
            received = receiver.recv() => {
                let Ok(envelope) = received else {
                    return ExternalOutcome::Failed {
                        code: "AgentTransport".into(),
                        message: "Agent event channel closed".into(),
                    };
                };
                let AgentProtocolPayload::Event { run_id, event } = envelope.payload else {
                    continue;
                };
                if run_id != run.id {
                    continue;
                }
                match event {
                    AgentRunEvent::MessageDelta { text, .. } => {
                        if full_text.len() + text.len() > run.limits.max_output_chars {
                            return ExternalOutcome::Failed {
                                code: "AgentOutputLimit".into(),
                                message: "Agent output exceeded the configured limit".into(),
                            };
                        }
                        full_text.push_str(&text);
                        let _ = channel.send(AgentRunEvent::MessageDelta {
                            run_id: run.id.clone(),
                            conversation_id: run.conversation_id.clone(),
                            text,
                        });
                    }
                    AgentRunEvent::Completed { full_text: final_text, .. } => {
                        return ExternalOutcome::Completed(
                            if final_text.is_empty() { full_text } else { final_text }
                        );
                    }
                    AgentRunEvent::Error { code, message, .. } => {
                        return ExternalOutcome::Failed { code, message };
                    }
                    other => { let _ = channel.send(other); }
                }
            }
        }
    }
}

fn complete_run(
    database_path: &Path,
    run: &AgentRun,
    full_text: String,
    channel: &Channel<AgentRunEvent>,
) {
    let _ = append_run_message(database_path, run, AgentMessageRole::Agent, &full_text);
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

fn cancel_run(database_path: &Path, run: &AgentRun, channel: &Channel<AgentRunEvent>) {
    let _ = finish_handoff_for_run(
        database_path,
        &run.id,
        crate::models::AgentHandoffStatus::Canceled,
        None,
    );
    if let Ok(run) = update_run_status(database_path, &run.id, AgentRunStatus::Canceled, None) {
        let _ = channel.send(AgentRunEvent::RunStatus { run });
    }
}

fn fail_run(
    database_path: &Path,
    run: &AgentRun,
    code: &str,
    message: &str,
    channel: &Channel<AgentRunEvent>,
) {
    let _ = update_run_status(database_path, &run.id, AgentRunStatus::Failed, None);
    let _ = finish_handoff_for_run(
        database_path,
        &run.id,
        crate::models::AgentHandoffStatus::Failed,
        None,
    );
    let _ = channel.send(AgentRunEvent::Error {
        run_id: Some(run.id.clone()),
        code: code.into(),
        message: message.into(),
        recoverable: true,
    });
}

enum ExternalOutcome {
    Completed(String),
    Canceled,
    Failed { code: String, message: String },
}

fn build_resume_pack(detail: &AgentConversationDetail) -> AgentResumePack {
    let recent_messages = detail
        .messages
        .iter()
        .rev()
        .take(12)
        .rev()
        .map(|message| AgentResumeMessage {
            role: format!("{:?}", message.role).to_lowercase(),
            content: message.content.chars().take(4_000).collect(),
        })
        .collect();
    AgentResumePack {
        summary: format!("Resume conversation: {}", detail.conversation.title),
        recent_messages,
        incomplete_run: None,
        context_references: Vec::new(),
    }
}
