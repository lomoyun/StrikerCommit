use std::fs;
use std::path::PathBuf;

use rusqlite::Connection;

use crate::models::{
    AgentConversationKind, AgentHandoffStatus, AgentMessageKind, AgentMessageRole,
    AgentRestartPolicy, AgentRunLimits, AgentRunStatus, AppendAgentMessageInput,
    CreateAgentConversationInput, CreateAgentTemplateInput, ProposeAgentHandoffInput,
    UpsertProjectAgentBindingInput,
};
use crate::storage::agent_conversation_store::{
    append_message, clone_conversation, create_conversation, get_conversation_detail,
};
use crate::storage::agent_execution_store::{
    create_process, create_run, mark_active_processes_interrupted, update_run_status,
};
use crate::storage::agent_handoff_store::{propose_handoff, transition_handoff};
use crate::storage::agent_registry_store::{
    create_template, list_bindings, list_templates, upsert_binding,
};
use crate::storage::migrations::initialize_database;
use crate::storage::task_store::unique_id;

struct Fixture {
    database_path: PathBuf,
    repository_path: PathBuf,
}

impl Fixture {
    fn new(name: &str) -> Self {
        let id = unique_id(name);
        let root = std::env::temp_dir().join(format!("striker-agent-{id}"));
        let repository_path = root.join("repository");
        fs::create_dir_all(&repository_path).expect("test repository should be created");
        Self {
            database_path: root.join("workspace.sqlite"),
            repository_path,
        }
    }

    fn repository(&self) -> String {
        self.repository_path.to_string_lossy().into_owned()
    }

    fn custom_binding(&self) -> crate::models::ProjectAgentBinding {
        let template = create_template(
            &self.database_path,
            CreateAgentTemplateInput {
                name: "Worker".into(),
                description: "Protocol test worker".into(),
                executable: "mock-worker".into(),
                arguments: vec!["--stdio".into()],
                capabilities: vec!["review".into()],
                default_model: Some("test".into()),
            },
        )
        .expect("template should be created");
        upsert_binding(
            &self.database_path,
            UpsertProjectAgentBindingInput {
                id: None,
                template_id: template.id,
                repository_path: self.repository(),
                display_name: "Review Worker".into(),
                working_directory: self.repository(),
                argument_overrides: Vec::new(),
                environment_secret_refs: Vec::new(),
                permissions: vec!["readRepository".into()],
                enabled: true,
                restart_policy: AgentRestartPolicy::Never,
            },
        )
        .expect("binding should be created")
    }

    fn conversation(&self) -> crate::models::AgentConversation {
        let binding = self.custom_binding();
        create_conversation(
            &self.database_path,
            CreateAgentConversationInput {
                repository_path: self.repository(),
                binding_id: binding.id,
                kind: AgentConversationKind::Direct,
                title: "Review this change".into(),
                parent_conversation_id: None,
            },
        )
        .expect("conversation should be created")
    }
}

#[test]
fn agent_workspace_migration_is_idempotent_and_complete() {
    let fixture = Fixture::new("migration");
    initialize_database(&fixture.database_path).expect("migration should work");
    initialize_database(&fixture.database_path).expect("migration should be idempotent");
    let connection = Connection::open(&fixture.database_path).expect("database should open");
    let versions: i64 = connection
        .query_row("SELECT COUNT(*) FROM schema_migrations", [], |row| {
            row.get(0)
        })
        .expect("versions should be readable");
    let tables: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type='table' AND name LIKE 'agent_%'",
            [],
            |row| row.get(0),
        )
        .expect("tables should be readable");
    assert_eq!(10, versions);
    assert_eq!(7, tables);
}

#[test]
fn system_agent_binding_is_stable_per_repository() {
    let fixture = Fixture::new("system-binding");
    let first =
        list_bindings(&fixture.database_path, &fixture.repository()).expect("bindings should list");
    let second = list_bindings(&fixture.database_path, &fixture.repository())
        .expect("bindings should list again");
    let templates = list_templates(&fixture.database_path).expect("templates should list");
    assert_eq!(1, first.len());
    assert_eq!(first[0].id, second[0].id);
    assert!(templates[0].is_system);
}

#[test]
fn conversation_messages_are_ordered_and_clone_is_explicit() {
    let fixture = Fixture::new("conversation");
    let conversation = fixture.conversation();
    for content in ["first", "second"] {
        append_message(
            &fixture.database_path,
            AppendAgentMessageInput {
                conversation_id: conversation.id.clone(),
                role: AgentMessageRole::User,
                kind: AgentMessageKind::Text,
                content: content.into(),
                run_id: None,
                handoff_id: None,
            },
        )
        .expect("message should append");
    }
    let detail = get_conversation_detail(&fixture.database_path, &conversation.id)
        .expect("conversation should load");
    let cloned =
        clone_conversation(&fixture.database_path, &conversation.id).expect("clone should work");
    let sequences = detail
        .messages
        .iter()
        .map(|item| item.sequence)
        .collect::<Vec<_>>();
    assert_eq!(vec![1, 2], sequences);
    assert_eq!(
        Some(conversation.id),
        cloned.conversation.parent_conversation_id
    );
    assert_eq!(AgentConversationKind::Cloned, cloned.conversation.kind);
}

#[test]
fn handoff_requires_confirmation_before_running() {
    let fixture = Fixture::new("handoff");
    let source = fixture.conversation();
    let target = fixture.custom_binding();
    let handoff = propose_handoff(
        &fixture.database_path,
        ProposeAgentHandoffInput {
            source_conversation_id: source.id,
            target_binding_id: target.id,
            task: "Review the patch".into(),
            context_references: vec!["diff:current".into()],
        },
    )
    .expect("handoff should be proposed");
    assert_eq!(AgentHandoffStatus::Proposed, handoff.status);
    assert!(transition_handoff(
        &fixture.database_path,
        &handoff.id,
        AgentHandoffStatus::Running
    )
    .is_err());
    let confirmed = transition_handoff(
        &fixture.database_path,
        &handoff.id,
        AgentHandoffStatus::Confirmed,
    )
    .expect("handoff should confirm");
    assert_eq!(AgentHandoffStatus::Confirmed, confirmed.status);
}

#[test]
fn run_and_process_transitions_preserve_recovery_state() {
    let fixture = Fixture::new("execution");
    let conversation = fixture.conversation();
    let process = create_process(&fixture.database_path, &conversation.binding_id, Some(42))
        .expect("process should be created");
    let duplicate = create_process(&fixture.database_path, &conversation.binding_id, Some(43))
        .expect("active process should be reused");
    assert_eq!(process.id, duplicate.id);
    let run = create_run(
        &fixture.database_path,
        &conversation.id,
        "Summarize changes",
        AgentRunLimits {
            timeout_ms: 30_000,
            max_output_chars: 16_000,
        },
    )
    .expect("run should be created");
    let running = update_run_status(
        &fixture.database_path,
        &run.id,
        AgentRunStatus::Running,
        None,
    )
    .expect("run should start");
    assert_eq!(AgentRunStatus::Running, running.status);
    let interrupted = mark_active_processes_interrupted(&fixture.database_path)
        .expect("active process should be interrupted");
    assert_eq!(1, interrupted);
}
