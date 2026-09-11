use std::path::PathBuf;
use std::time::Duration;

use tokio::io::AsyncReadExt;
use tokio::process::Child;
use tokio::sync::{broadcast, mpsc, oneshot};
use tokio::time::{interval, timeout};

use crate::agent::protocol::{AgentProtocolEnvelope, AgentProtocolPayload};
use crate::agent::transport::AgentTransport;
use crate::models::AgentProcessStatus;
use crate::storage::agent_execution_store::update_process_status;
use crate::storage::task_store::unique_id;

const SHUTDOWN_TIMEOUT: Duration = Duration::from_secs(2);
const STDERR_LIMIT: usize = 16 * 1024;

pub(super) enum ProcessCommand {
    Send(Box<AgentProtocolEnvelope>),
    Shutdown(oneshot::Sender<()>),
}

pub(super) async fn run_process_owner<T: AgentTransport>(
    database_path: PathBuf,
    process_id: String,
    mut child: Child,
    mut transport: T,
    mut commands: mpsc::Receiver<ProcessCommand>,
    events: broadcast::Sender<AgentProtocolEnvelope>,
) {
    let mut health = interval(Duration::from_millis(250));
    loop {
        tokio::select! {
            command = commands.recv() => {
                if handle_command(command, &mut child, &mut transport).await {
                    let _ = update_process_status(
                        &database_path, &process_id, AgentProcessStatus::Stopped, Some("requested"),
                    );
                    break;
                }
            }
            received = transport.receive() => match received {
                Ok(envelope) => { let _ = events.send(envelope); }
                Err(error) => {
                    let _ = update_process_status(
                        &database_path, &process_id, AgentProcessStatus::Failed, Some(&error.message),
                    );
                    break;
                }
            },
            _ = health.tick() => {
                if let Ok(Some(status)) = child.try_wait() {
                    let state = if status.success() {
                        AgentProcessStatus::Stopped
                    } else {
                        AgentProcessStatus::Failed
                    };
                    let _ = update_process_status(
                        &database_path, &process_id, state, Some("process exited"),
                    );
                    break;
                }
            }
        }
    }
}

async fn handle_command<T: AgentTransport>(
    command: Option<ProcessCommand>,
    child: &mut Child,
    transport: &mut T,
) -> bool {
    match command {
        Some(ProcessCommand::Send(envelope)) => transport.send(&envelope).await.is_err(),
        Some(ProcessCommand::Shutdown(done)) => {
            let envelope = AgentProtocolEnvelope::new(
                unique_id("agent-message"),
                AgentProtocolPayload::Shutdown,
            );
            let _ = transport.send(&envelope).await;
            if timeout(SHUTDOWN_TIMEOUT, child.wait()).await.is_err() {
                let _ = child.kill().await;
                let _ = child.wait().await;
            }
            let _ = done.send(());
            true
        }
        None => true,
    }
}

pub(super) async fn collect_stderr(
    mut stderr: tokio::process::ChildStderr,
    events: broadcast::Sender<AgentProtocolEnvelope>,
) {
    let mut buffer = Vec::new();
    let mut chunk = [0_u8; 1024];
    let mut dropped = 0;
    while let Ok(read) = stderr.read(&mut chunk).await {
        if read == 0 {
            break;
        }
        let remaining = STDERR_LIMIT.saturating_sub(buffer.len());
        buffer.extend_from_slice(&chunk[..read.min(remaining)]);
        dropped += read.saturating_sub(remaining);
    }
    if buffer.is_empty() && dropped == 0 {
        return;
    }
    let envelope = AgentProtocolEnvelope::new(
        unique_id("agent-diagnostic"),
        AgentProtocolPayload::Diagnostic {
            level: "stderr".into(),
            message: String::from_utf8_lossy(&buffer).into_owned(),
            dropped_bytes: dropped,
        },
    );
    let _ = events.send(envelope);
}
