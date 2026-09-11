use std::sync::Arc;

use tauri::ipc::Channel;
use tauri::State;

use crate::agent::commands::{database_path, start_agent_run_core};
use crate::agent::runtime::AgentWorkspaceRuntime;
use crate::error::AppError;
use crate::models::{
    AgentConversationKind, AgentHandoff, AgentHandoffStatus, AgentMessageKind, AgentMessageRecord,
    AgentMessageRole, AgentRunEvent, AppendAgentMessageInput, ConfirmAgentHandoffInput,
    CreateAgentConversationInput, ProposeAgentHandoffInput, StartAgentRunInput,
};
use crate::storage::agent_conversation_store;
use crate::storage::agent_handoff_store;
use crate::storage::agent_registry_store;

#[tauri::command]
pub fn propose_agent_handoff(
    app: tauri::AppHandle,
    input: ProposeAgentHandoffInput,
) -> Result<AgentHandoff, AppError> {
    agent_handoff_store::propose_handoff(&database_path(&app)?, input)
}

#[tauri::command]
pub async fn confirm_agent_handoff(
    app: tauri::AppHandle,
    input: ConfirmAgentHandoffInput,
    on_event: Channel<AgentRunEvent>,
    runtime: State<'_, Arc<AgentWorkspaceRuntime>>,
    dsh: State<'_, Arc<crate::dsh::runtime::DshRuntime>>,
) -> Result<AgentHandoff, AppError> {
    let database = database_path(&app)?;
    let handoff = agent_handoff_store::transition_handoff(
        &database,
        &input.handoff_id,
        AgentHandoffStatus::Confirmed,
    )?;
    let source = agent_conversation_store::get_conversation_detail(
        &database,
        &handoff.source_conversation_id,
    )?;
    let target = agent_registry_store::get_binding(&database, &handoff.target_binding_id)?;
    if source.conversation.repository_path != target.repository_path {
        return Err(AppError::validation(
            "Handoff target must belong to the same repository",
            "confirmed handoff repository mismatch",
        ));
    }
    let conversation = agent_conversation_store::create_conversation(
        &database,
        CreateAgentConversationInput {
            repository_path: target.repository_path,
            binding_id: target.id.clone(),
            kind: AgentConversationKind::Direct,
            title: format!("Handoff: {}", handoff.task),
            parent_conversation_id: Some(source.conversation.id),
        },
    )?;
    let run_input = StartAgentRunInput {
            conversation_id: conversation.id.clone(),
            binding_id: target.id.clone(),
            message: handoff.task,
            limits: input.limits,
        };
    let dispatched = async {
        if target.template_id == crate::dsh::store::TEMPLATE_ID {
            let client = dsh.get(&app).await?;
            let session = crate::dsh::store::bind(&database, &conversation)?;
            let native = crate::dsh::commands::parse(client.request("conversationCreate", serde_json::json!({"sessionId":session,"title":conversation.title})).await?)?;
            crate::dsh::store::project(&database, &conversation.id, &native)?;
            crate::dsh::runs::start(database.clone(), run_input, on_event, client, runtime.inner().clone(), None, None).await
        } else {
            start_agent_run_core(database.clone(), run_input, on_event, runtime.inner().clone()).await
        }
    }.await;
    let run = match dispatched { Ok(run)=>run, Err(error)=>{
        let _ = agent_handoff_store::transition_handoff(&database, &handoff.id, AgentHandoffStatus::Failed);
        return Err(error);
    }};
    agent_handoff_store::attach_handoff_run(&database, &handoff.id, &conversation.id, &run.id)?;
    // A fast local/provider response may finish before the handoff mapping is attached.
    let latest = crate::storage::agent_execution_store::get_run(&database, &run.id)?;
    let terminal = match latest.status {
        crate::models::AgentRunStatus::Completed => Some(AgentHandoffStatus::Completed),
        crate::models::AgentRunStatus::Canceled => Some(AgentHandoffStatus::Canceled),
        crate::models::AgentRunStatus::Failed => Some(AgentHandoffStatus::Failed), _=>None,
    };
    if let Some(status) = terminal { agent_handoff_store::finish_handoff_for_run(&database, &run.id, status, latest.result_summary.as_deref())?; }
    agent_handoff_store::get_handoff(&database, &handoff.id)
}

#[tauri::command]
pub fn update_agent_handoff(
    app: tauri::AppHandle,
    handoff_id: String,
    status: AgentHandoffStatus,
) -> Result<AgentHandoff, AppError> {
    if status == AgentHandoffStatus::Confirmed || status == AgentHandoffStatus::Running {
        return Err(AppError::validation(
            "Use confirm handoff to dispatch work",
            "generic handoff update cannot dispatch",
        ));
    }
    agent_handoff_store::transition_handoff(&database_path(&app)?, &handoff_id, status)
}

#[tauri::command]
pub fn list_agent_handoffs(
    app: tauri::AppHandle,
    conversation_id: String,
) -> Result<Vec<AgentHandoff>, AppError> {
    agent_handoff_store::list_handoffs(&database_path(&app)?, &conversation_id)
}

#[tauri::command]
pub fn adopt_agent_handoff(
    app: tauri::AppHandle,
    handoff_id: String,
) -> Result<AgentMessageRecord, AppError> {
    let database = database_path(&app)?;
    let handoff = agent_handoff_store::get_handoff(&database, &handoff_id)?;
    if handoff.status != AgentHandoffStatus::Completed {
        return Err(AppError::validation(
            "Only completed handoff results can be adopted",
            "adopt_agent_handoff received a non-completed handoff",
        ));
    }
    let detail = agent_conversation_store::get_conversation_detail(
        &database,
        &handoff.source_conversation_id,
    )?;
    if let Some(existing) = detail
        .messages
        .into_iter()
        .find(|message| message.handoff_id.as_deref() == Some(&handoff.id))
    {
        return Ok(existing);
    }
    let summary = handoff.result_summary.ok_or_else(|| {
        AppError::validation(
            "The handoff has no result summary",
            "completed handoff result_summary was empty",
        )
    })?;
    agent_conversation_store::append_message(
        &database,
        AppendAgentMessageInput {
            conversation_id: handoff.source_conversation_id,
            role: AgentMessageRole::Agent,
            kind: AgentMessageKind::Handoff,
            content: summary,
            run_id: handoff.run_id,
            handoff_id: Some(handoff.id),
        },
    )
}
