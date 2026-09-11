use std::collections::HashMap;
use std::path::Path;
use std::process::Stdio;
use std::time::Duration;

use tokio::io::BufReader;
use tokio::process::{Child, Command};
use tokio::sync::{broadcast, mpsc, oneshot, Mutex};
use tokio::time::timeout;

use crate::agent::process_runtime::{collect_stderr, run_process_owner, ProcessCommand};
use crate::agent::protocol::{AgentProtocolEnvelope, AgentProtocolPayload, AGENT_PROTOCOL_VERSION};
use crate::agent::transport::{AgentTransport, JsonLinesStdioTransport};
use crate::error::AppError;
use crate::models::{AgentProcess, AgentProcessStatus, AgentTemplate, ProjectAgentBinding};
use crate::storage::agent_execution_store::{
    create_process, mark_process_ready, update_process_status,
};
use crate::storage::task_store::unique_id;

const HANDSHAKE_TIMEOUT: Duration = Duration::from_secs(5);
const SHUTDOWN_TIMEOUT: Duration = Duration::from_secs(2);

pub struct AgentProcessSupervisor {
    processes: Mutex<HashMap<String, ManagedProcess>>,
    events: broadcast::Sender<AgentProtocolEnvelope>,
}

#[derive(Clone)]
struct ManagedProcess {
    sender: mpsc::Sender<ProcessCommand>,
}

impl AgentProcessSupervisor {
    pub fn new() -> Self {
        let (events, _) = broadcast::channel(256);
        Self {
            processes: Mutex::new(HashMap::new()),
            events,
        }
    }

    pub fn subscribe(&self) -> broadcast::Receiver<AgentProtocolEnvelope> {
        self.events.subscribe()
    }

    pub async fn start(
        &self,
        database_path: &Path,
        template: &AgentTemplate,
        binding: &ProjectAgentBinding,
    ) -> Result<AgentProcess, AppError> {
        validate_launch(template, binding)?;
        let mut processes = self.processes.lock().await;
        if let Some(managed) = processes.get(&binding.id).cloned() {
            if let Some(active) = crate::storage::agent_execution_store::find_active_process(
                database_path,
                &binding.id,
            )? {
                return Ok(active);
            }
            processes.remove(&binding.id);
            drop(managed);
        }
        let (process, managed) =
            launch_process(database_path, template, binding, self.events.clone()).await?;
        processes.insert(binding.id.clone(), managed);
        Ok(process)
    }

    pub async fn send(
        &self,
        binding_id: &str,
        envelope: AgentProtocolEnvelope,
    ) -> Result<(), AppError> {
        let sender = self
            .processes
            .lock()
            .await
            .get(binding_id)
            .map(|managed| managed.sender.clone())
            .ok_or_else(|| process_not_running(binding_id))?;
        sender
            .send(ProcessCommand::Send(Box::new(envelope)))
            .await
            .map_err(|_| process_not_running(binding_id))
    }

    pub async fn stop(&self, binding_id: &str) -> Result<(), AppError> {
        let managed = self.processes.lock().await.remove(binding_id);
        let Some(managed) = managed else {
            return Ok(());
        };
        let (done_tx, done_rx) = oneshot::channel();
        managed
            .sender
            .send(ProcessCommand::Shutdown(done_tx))
            .await
            .map_err(|_| process_not_running(binding_id))?;
        timeout(SHUTDOWN_TIMEOUT + Duration::from_secs(1), done_rx)
            .await
            .map_err(|_| process_not_running(binding_id))?
            .map_err(|_| process_not_running(binding_id))
    }
}

impl Default for AgentProcessSupervisor {
    fn default() -> Self {
        Self::new()
    }
}

async fn launch_process(
    database_path: &Path,
    template: &AgentTemplate,
    binding: &ProjectAgentBinding,
    events: broadcast::Sender<AgentProtocolEnvelope>,
) -> Result<(AgentProcess, ManagedProcess), AppError> {
    let mut child = spawn_child(template, binding)?;
    let pid = child.id();
    let process = create_process(database_path, &binding.id, pid)?;
    let stdin = child.stdin.take().ok_or_else(missing_pipe)?;
    let stdout = child.stdout.take().ok_or_else(missing_pipe)?;
    let stderr = child.stderr.take().ok_or_else(missing_pipe)?;
    let mut transport = JsonLinesStdioTransport::new(BufReader::new(stdout), stdin);
    if let Err(error) = handshake(&mut transport, template).await {
        let _ = child.kill().await;
        let _ = update_process_status(
            database_path,
            &process.id,
            AgentProcessStatus::Failed,
            Some(&error.message),
        );
        return Err(error);
    }
    let ready = mark_process_ready(database_path, &process.id, AGENT_PROTOCOL_VERSION)?;
    let (sender, receiver) = mpsc::channel(64);
    let database_path = database_path.to_path_buf();
    let process_id = process.id.clone();
    tokio::spawn(collect_stderr(stderr, events.clone()));
    tokio::spawn(run_process_owner(
        database_path,
        process_id.clone(),
        child,
        transport,
        receiver,
        events,
    ));
    Ok((ready, ManagedProcess { sender }))
}

fn spawn_child(template: &AgentTemplate, binding: &ProjectAgentBinding) -> Result<Child, AppError> {
    let mut command = Command::new(&template.executable);
    command
        .args(&template.arguments)
        .args(&binding.argument_overrides)
        .current_dir(&binding.working_directory)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .kill_on_drop(true);
    command.spawn().map_err(|error| {
        AppError::agent_process("Agent process could not be started", error.to_string())
    })
}

async fn handshake<T: AgentTransport>(
    transport: &mut T,
    template: &AgentTemplate,
) -> Result<(), AppError> {
    let hello = AgentProtocolEnvelope::new(
        unique_id("agent-message"),
        AgentProtocolPayload::Hello {
            client_name: "StrikerCommit".into(),
            requested_capabilities: template.capabilities.clone(),
        },
    );
    transport.send(&hello).await?;
    let response = timeout(HANDSHAKE_TIMEOUT, transport.receive())
        .await
        .map_err(|_| {
            AppError::agent_protocol("Agent handshake timed out", "no helloAck received")
        })??;
    let AgentProtocolPayload::HelloAck { capabilities, .. } = response.payload else {
        return Err(AppError::agent_protocol(
            "Agent handshake was rejected",
            "first response was not helloAck",
        ));
    };
    if !template
        .capabilities
        .iter()
        .all(|capability| capabilities.contains(capability))
    {
        return Err(AppError::agent_protocol(
            "Agent is missing required capabilities",
            "helloAck capability set was incomplete",
        ));
    }
    Ok(())
}

fn validate_launch(
    template: &AgentTemplate,
    binding: &ProjectAgentBinding,
) -> Result<(), AppError> {
    if template.is_system || template.executable.trim().is_empty() {
        return Err(AppError::agent_process(
            "The built-in Agent does not use an external process",
            "launch requested for an in-process template",
        ));
    }
    if !binding.enabled {
        return Err(AppError::validation(
            "This project Agent is disabled",
            "launch requested for a disabled binding",
        ));
    }
    Ok(())
}

fn missing_pipe() -> AppError {
    AppError::agent_process(
        "Agent process communication could not be initialized",
        "stdio pipe was unavailable",
    )
}

fn process_not_running(binding_id: &str) -> AppError {
    AppError::agent_process(
        "Agent process is not running",
        format!("no managed process for binding {binding_id}"),
    )
}
