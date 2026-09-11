use std::path::PathBuf;
use std::sync::Arc;

use tauri::ipc::Channel;
use tauri::{Manager, State};

use crate::agent::external_run::{start_external_run, ExternalRunInput};
use crate::agent::protocol::{AgentProtocolEnvelope, AgentProtocolPayload};
use crate::agent::runtime::AgentWorkspaceRuntime;
use crate::agent::system_run::start_system_run;
use crate::error::AppError;
use crate::models::*;
use crate::storage::agent_conversation_store;
use crate::storage::agent_execution_store;
use crate::storage::agent_registry_store;
use crate::storage::task_store::unique_id;

const DEFAULT_TIMEOUT_MS: u64 = 120_000;
const DEFAULT_OUTPUT_CHARS: usize = 64_000;

#[tauri::command]
pub fn list_agent_templates(app: tauri::AppHandle) -> Result<Vec<AgentTemplate>, AppError> {
    agent_registry_store::list_templates(&database_path(&app)?)
}

#[tauri::command]
pub fn create_agent_template(
    app: tauri::AppHandle,
    input: CreateAgentTemplateInput,
) -> Result<AgentTemplate, AppError> {
    agent_registry_store::create_template(&database_path(&app)?, input)
}

#[tauri::command]
pub fn update_agent_template(
    app: tauri::AppHandle,
    input: UpdateAgentTemplateInput,
) -> Result<AgentTemplate, AppError> {
    agent_registry_store::update_template(&database_path(&app)?, input)
}

#[tauri::command]
pub fn delete_agent_template(app: tauri::AppHandle, template_id: String) -> Result<(), AppError> {
    agent_registry_store::delete_template(&database_path(&app)?, &template_id)
}

#[tauri::command]
pub fn list_project_agents(
    app: tauri::AppHandle,
    repository_path: String,
    runtime: State<'_, Arc<AgentWorkspaceRuntime>>,
) -> Result<Vec<ProjectAgentBinding>, AppError> {
    let database = database_path(&app)?;
    runtime.recover_process_state(&database)?;
    crate::dsh::store::ensure_binding(&database, &repository_path)?;
    let mut bindings = agent_registry_store::list_bindings(&database, &repository_path)?;
    bindings.sort_by_key(|binding| binding.template_id != crate::dsh::store::TEMPLATE_ID);
    Ok(bindings)
}

#[tauri::command]
pub fn upsert_project_agent(
    app: tauri::AppHandle,
    input: UpsertProjectAgentBindingInput,
) -> Result<ProjectAgentBinding, AppError> {
    agent_registry_store::upsert_binding(&database_path(&app)?, input)
}

#[tauri::command]
pub fn remove_project_agent(app: tauri::AppHandle, binding_id: String) -> Result<(), AppError> {
    agent_registry_store::remove_binding(&database_path(&app)?, &binding_id)
}

#[tauri::command]
pub fn list_agent_conversations(
    app: tauri::AppHandle,
    repository_path: String,
    binding_id: Option<String>,
) -> Result<Vec<AgentConversation>, AppError> {
    agent_conversation_store::list_conversations(
        &database_path(&app)?,
        &repository_path,
        binding_id.as_deref(),
    )
}

#[tauri::command]
pub fn create_agent_conversation(
    app: tauri::AppHandle,
    input: CreateAgentConversationInput,
) -> Result<AgentConversation, AppError> {
    let binding = agent_registry_store::get_binding(&database_path(&app)?, &input.binding_id)?;
    if binding.template_id == crate::dsh::store::TEMPLATE_ID { return Err(crate::dsh::failure("DSH_ROUTE", "请使用 DSH 新建对话入口")); }
    agent_conversation_store::create_conversation(&database_path(&app)?, input)
}

#[tauri::command]
pub fn get_agent_conversation(
    app: tauri::AppHandle,
    conversation_id: String,
) -> Result<AgentConversationDetail, AppError> {
    agent_conversation_store::get_conversation_detail(&database_path(&app)?, &conversation_id)
}

#[tauri::command]
pub fn clone_agent_conversation(
    app: tauri::AppHandle,
    conversation_id: String,
) -> Result<AgentConversationDetail, AppError> {
    require_legacy_conversation(&database_path(&app)?, &conversation_id)?;
    agent_conversation_store::clone_conversation(&database_path(&app)?, &conversation_id)
}

#[tauri::command]
pub fn update_agent_conversation_status(
    app: tauri::AppHandle,
    conversation_id: String,
    status: AgentConversationStatus,
) -> Result<AgentConversation, AppError> {
    require_legacy_conversation(&database_path(&app)?, &conversation_id)?;
    agent_conversation_store::set_conversation_status(
        &database_path(&app)?,
        &conversation_id,
        status,
    )
}

#[tauri::command]
pub async fn start_agent_process(
    app: tauri::AppHandle,
    binding_id: String,
    runtime: State<'_, Arc<AgentWorkspaceRuntime>>,
) -> Result<AgentProcess, AppError> {
    let database = database_path(&app)?;
    let binding = agent_registry_store::get_binding(&database, &binding_id)?;
    let template = agent_registry_store::get_template(&database, &binding.template_id)?;
    runtime
        .supervisor
        .start(&database, &template, &binding)
        .await
}

#[tauri::command]
pub async fn stop_agent_process(
    binding_id: String,
    runtime: State<'_, Arc<AgentWorkspaceRuntime>>,
) -> Result<(), AppError> {
    runtime.supervisor.stop(&binding_id).await
}

#[tauri::command]
pub async fn start_agent_run(
    app: tauri::AppHandle,
    input: StartAgentRunInput,
    on_event: Channel<AgentRunEvent>,
    runtime: State<'_, Arc<AgentWorkspaceRuntime>>,
) -> Result<AgentRun, AppError> {
    let database = database_path(&app)?;
    start_agent_run_core(database, input, on_event, runtime.inner().clone()).await
}

pub(super) async fn start_agent_run_core(
    database: PathBuf,
    input: StartAgentRunInput,
    on_event: Channel<AgentRunEvent>,
    runtime: Arc<AgentWorkspaceRuntime>,
) -> Result<AgentRun, AppError> {
    let detail =
        agent_conversation_store::get_conversation_detail(&database, &input.conversation_id)?;
    if detail.conversation.binding_id != input.binding_id {
        return Err(AppError::validation(
            "Conversation and Agent do not match",
            "start_agent_run binding mismatch",
        ));
    }
    let binding = agent_registry_store::get_binding(&database, &input.binding_id)?;
    let template = agent_registry_store::get_template(&database, &binding.template_id)?;
    if template.adapter_kind == "dsh" {
        return Err(crate::dsh::failure("DSH_ROUTE", "DSH 对话需要使用 DSH 运行入口"));
    }
    if template.is_system {
        return start_system_run(
            database,
            input.conversation_id,
            input.message,
            input.limits,
            on_event,
            runtime,
        )
        .await;
    }
    start_external_run(
        ExternalRunInput {
            database_path: database,
            detail,
            template,
            binding,
            message: input.message,
            limits: input.limits.unwrap_or_else(default_limits),
            on_event,
        },
        runtime,
    )
    .await
}

#[tauri::command]
pub async fn cancel_agent_run(
    app: tauri::AppHandle,
    run_id: String,
    runtime: State<'_, Arc<AgentWorkspaceRuntime>>,
) -> Result<(), AppError> {
    let database = database_path(&app)?;
    let run = agent_execution_store::get_run(&database, &run_id)?;
    if runtime.cancel(&run_id)? {
        let envelope = AgentProtocolEnvelope::new(
            unique_id("agent-message"),
            AgentProtocolPayload::Cancel {
                run_id: run_id.clone(),
            },
        );
        let _ = runtime.supervisor.send(&run.binding_id, envelope).await;
    }
    Ok(())
}

#[tauri::command]
pub fn list_agent_runs(
    app: tauri::AppHandle,
    conversation_id: String,
) -> Result<Vec<AgentRun>, AppError> {
    agent_execution_store::list_runs(&database_path(&app)?, &conversation_id)
}

pub(crate) fn database_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    app.path()
        .app_data_dir()
        .map(|path| path.join("adw.sqlite"))
        .map_err(|error| {
            AppError::storage("Agent workspace storage is unavailable", error.to_string())
        })
}

fn default_limits() -> AgentRunLimits {
    AgentRunLimits {
        timeout_ms: DEFAULT_TIMEOUT_MS,
        max_output_chars: DEFAULT_OUTPUT_CHARS,
    }
}

fn require_legacy_conversation(database: &std::path::Path, id: &str) -> Result<(), AppError> {
    let detail = agent_conversation_store::get_conversation_detail(database, id)?;
    let binding = agent_registry_store::get_binding(database, &detail.conversation.binding_id)?;
    if binding.template_id == crate::dsh::store::TEMPLATE_ID { return Err(crate::dsh::failure("DSH_ROUTE", "请使用 DSH 会话管理入口")); }
    Ok(())
}
