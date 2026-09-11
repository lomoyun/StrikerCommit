use std::{path::PathBuf, sync::Arc};
use serde_json::{json, Value};
use tauri::{State, ipc::Channel};
use crate::{error::AppError, models::*, agent::runtime::AgentWorkspaceRuntime, storage::{agent_conversation_store, agent_registry_store}};
use super::{runtime::DshRuntime, models::*, store, failure};

pub fn database(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    crate::agent::commands::database_path(app)
}
#[tauri::command]
pub async fn dsh_request(app: tauri::AppHandle, operation: Operation, input: Value, runtime: State<'_, Arc<DshRuntime>>) -> Result<Value, AppError> {
    if !input.is_object() { return Err(failure("DSH_INPUT", "请求格式无效")); }
    runtime.get(&app).await?.request(operation.name(), input).await
}
#[tauri::command]
pub async fn create_dsh_conversation(app: tauri::AppHandle, input: CreateConversation, runtime: State<'_, Arc<DshRuntime>>) -> Result<AgentConversation, AppError> {
    let database = database(&app)?;
    let binding = agent_registry_store::get_binding(&database, &input.binding_id)?;
    if binding.template_id != store::TEMPLATE_ID { return Err(failure("DSH_SCOPE", "请选择 DSH Agent")); }
    let client = runtime.get(&app).await?;
    let conversation = agent_conversation_store::create_conversation(&database, CreateAgentConversationInput {
        repository_path: input.repository_path, binding_id: input.binding_id, kind: AgentConversationKind::Direct,
        title: input.title.clone(), parent_conversation_id: None })?;
    let session = store::bind(&database, &conversation)?;
    let result = client.request("conversationCreate", json!({"sessionId":session,"title":input.title,"choice":input.choice})).await?;
    let native = parse(result)?; store::project(&database, &conversation.id, &native)?;
    Ok(agent_conversation_store::get_conversation_detail(&database, &conversation.id)?.conversation)
}
#[tauri::command]
pub async fn open_dsh_conversation(app: tauri::AppHandle, repository_path: String, conversation_id: String, runtime: State<'_, Arc<DshRuntime>>) -> Result<ConversationView, AppError> {
    let database = database(&app)?; let session = store::session(&database, &repository_path, &conversation_id)?;
    let native = parse(runtime.get(&app).await?.request("conversationOpen", json!({"sessionId":session})).await?)?;
    store::project(&database, &conversation_id, &native)?;
    Ok(ConversationView { detail: agent_conversation_store::get_conversation_detail(&database, &conversation_id)?, native })
}
#[tauri::command]
pub async fn change_dsh_conversation(app: tauri::AppHandle, input: ConversationChange, runtime: State<'_, Arc<DshRuntime>>) -> Result<ConversationView, AppError> {
    let database = database(&app)?; let session = store::session(&database, &input.repository_path, &input.conversation_id)?;
    let mut request = json!({"sessionId":session,"revision":input.revision});
    if let Some(title) = input.title { request["title"] = json!(title); } if let Some(archived) = input.archived { request["archived"] = json!(archived); }
    let native = parse(runtime.get(&app).await?.request("conversationChange", request).await?)?;
    store::project(&database, &input.conversation_id, &native)?;
    Ok(ConversationView { detail: agent_conversation_store::get_conversation_detail(&database, &input.conversation_id)?, native })
}
#[tauri::command]
pub async fn start_dsh_run(app: tauri::AppHandle, input: StartDshRun, on_event: Channel<AgentRunEvent>, runtime: State<'_, Arc<DshRuntime>>, agents: State<'_, Arc<AgentWorkspaceRuntime>>) -> Result<AgentRun, AppError> {
    let client = runtime.get(&app).await?;
    super::runs::start(database(&app)?, input.run, on_event, client, agents.inner().clone(), input.review_session_id, input.turn_id).await
}
pub fn parse(value: Value) -> Result<NativeConversation, AppError> { serde_json::from_value(value).map_err(|_| failure("DSH_PROTOCOL", "DSH 会话格式无效")) }
