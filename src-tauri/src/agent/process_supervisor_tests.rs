use std::fs;
use std::path::PathBuf;
use std::time::Duration;

use tokio::sync::broadcast;
use tokio::time::timeout;

use super::process_supervisor::AgentProcessSupervisor;
use super::protocol::{AgentProtocolEnvelope, AgentProtocolPayload};
use crate::models::{
    AgentProcessStatus, AgentRestartPolicy, AgentRunEvent, CreateAgentTemplateInput,
    UpsertProjectAgentBindingInput,
};
use crate::storage::agent_execution_store::find_active_process;
use crate::storage::agent_registry_store::{create_template, upsert_binding};
use crate::storage::task_store::unique_id;

struct ProcessFixture {
    database_path: PathBuf,
    binding: crate::models::ProjectAgentBinding,
    template: crate::models::AgentTemplate,
}

impl ProcessFixture {
    fn new() -> Self {
        let root = std::env::temp_dir().join(unique_id("agent-process-test"));
        let repository = root.join("repository");
        fs::create_dir_all(&repository).expect("test repository should exist");
        let database_path = root.join("workspace.sqlite");
        let worker = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../scripts/agent-protocol-mock-worker.mjs");
        let template = create_template(
            &database_path,
            CreateAgentTemplateInput {
                name: "Mock protocol worker".into(),
                description: "Process supervisor integration fixture".into(),
                executable: "node".into(),
                arguments: vec![worker.to_string_lossy().into_owned()],
                capabilities: vec!["review".into()],
                default_model: None,
            },
        )
        .expect("template should be created");
        let binding = upsert_binding(
            &database_path,
            UpsertProjectAgentBindingInput {
                id: None,
                template_id: template.id.clone(),
                repository_path: repository.to_string_lossy().into_owned(),
                display_name: "Mock Worker".into(),
                working_directory: repository.to_string_lossy().into_owned(),
                argument_overrides: Vec::new(),
                environment_secret_refs: Vec::new(),
                permissions: vec!["readRepository".into()],
                enabled: true,
                restart_policy: AgentRestartPolicy::Never,
            },
        )
        .expect("binding should be created");
        Self {
            database_path,
            binding,
            template,
        }
    }
}

#[tokio::test]
async fn managed_worker_handshakes_streams_and_stops() {
    let fixture = ProcessFixture::new();
    let supervisor = AgentProcessSupervisor::new();
    let mut events = supervisor.subscribe();
    let process = supervisor
        .start(&fixture.database_path, &fixture.template, &fixture.binding)
        .await
        .expect("worker should start");
    assert_eq!(AgentProcessStatus::Idle, process.status);
    assert_eq!(Some("1".into()), process.protocol_version);

    supervisor
        .send(
            &fixture.binding.id,
            run_message("run-test", "conversation-test"),
        )
        .await
        .expect("run message should send");
    let event = receive_run_event(&mut events, "run-test").await;
    assert!(matches!(
        event,
        AgentRunEvent::MessageDelta { text, .. } if text == "mock result"
    ));

    supervisor
        .stop(&fixture.binding.id)
        .await
        .expect("worker should stop");
    tokio::time::sleep(Duration::from_millis(50)).await;
    let active = find_active_process(&fixture.database_path, &fixture.binding.id)
        .expect("process state should load");
    assert!(active.is_none());
}

fn run_message(run_id: &str, conversation_id: &str) -> AgentProtocolEnvelope {
    AgentProtocolEnvelope::new(
        unique_id("agent-message"),
        AgentProtocolPayload::Run {
            run_id: run_id.into(),
            conversation_id: conversation_id.into(),
            input: "Review this change".into(),
            resume_pack: None,
        },
    )
}

async fn receive_run_event(
    receiver: &mut broadcast::Receiver<AgentProtocolEnvelope>,
    expected_run_id: &str,
) -> AgentRunEvent {
    timeout(Duration::from_secs(5), async {
        loop {
            let envelope = receiver
                .recv()
                .await
                .expect("event channel should stay open");
            if let AgentProtocolPayload::Event { run_id, event } = envelope.payload {
                if run_id == expected_run_id {
                    return event;
                }
            }
        }
    })
    .await
    .expect("worker event should arrive")
}
