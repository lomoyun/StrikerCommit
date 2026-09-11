use std::path::Path;

use rusqlite::{params, Connection};

use crate::error::AppError;
use crate::models::{
    AgentConversation, AgentConversationDetail, AgentConversationKind, AgentConversationStatus,
    AgentMessageKind, AgentMessageRecord, AgentMessageRole, AppendAgentMessageInput,
    CreateAgentConversationInput,
};
use crate::storage::agent_conversation_rows::{
    conversation_status_to_str, get_conversation_row, insert_conversation, insert_message,
    list_conversation_rows, list_message_rows, next_sequence,
};
use crate::storage::agent_registry_rows::canonical_directory;
use crate::storage::agent_registry_store::get_binding;
use crate::storage::agent_values::{to_storage_error, utc_timestamp};
use crate::storage::migrations::open_database;
use crate::storage::task_store::unique_id;

pub fn create_conversation(
    database_path: &Path,
    input: CreateAgentConversationInput,
) -> Result<AgentConversation, AppError> {
    validate_create_input(&input)?;
    let repository = canonical_directory(&input.repository_path, "repository")?;
    let binding = get_binding(database_path, &input.binding_id)?;
    if binding.repository_path != repository.to_string_lossy() {
        return Err(AppError::validation(
            "Agent conversation does not match the selected repository",
            "conversation binding repository mismatch",
        ));
    }
    let now = utc_timestamp();
    let conversation = AgentConversation {
        id: unique_id("agent-conversation"),
        repository_path: repository.to_string_lossy().into_owned(),
        binding_id: input.binding_id,
        kind: input.kind,
        title: input.title.trim().to_string(),
        status: AgentConversationStatus::Active,
        parent_conversation_id: input.parent_conversation_id,
        created_at: now.clone(),
        updated_at: now,
    };
    insert_conversation(&open_database(database_path)?, &conversation)?;
    Ok(conversation)
}

pub fn list_conversations(
    database_path: &Path,
    repository_path: &str,
    binding_id: Option<&str>,
) -> Result<Vec<AgentConversation>, AppError> {
    if repository_path.trim().is_empty() {
        return Err(AppError::validation(
            "Repository path is required",
            "list_agent_conversations received an empty repository path",
        ));
    }
    list_conversation_rows(&open_database(database_path)?, repository_path, binding_id)
}

pub fn get_conversation_detail(
    database_path: &Path,
    conversation_id: &str,
) -> Result<AgentConversationDetail, AppError> {
    let connection = open_database(database_path)?;
    Ok(AgentConversationDetail {
        conversation: get_conversation_row(&connection, conversation_id)?,
        messages: list_message_rows(&connection, conversation_id)?,
    })
}

pub fn append_message(
    database_path: &Path,
    input: AppendAgentMessageInput,
) -> Result<AgentMessageRecord, AppError> {
    validate_message(&input)?;
    let mut connection = open_database(database_path)?;
    let tx = connection.transaction().map_err(to_storage_error)?;
    get_conversation_row(&tx, &input.conversation_id)?;
    let sequence = next_sequence(&tx, &input.conversation_id)?;
    let message = build_message(input, sequence);
    insert_message(&tx, &message)?;
    touch_conversation(&tx, &message)?;
    tx.commit().map_err(to_storage_error)?;
    Ok(message)
}

pub fn clone_conversation(
    database_path: &Path,
    conversation_id: &str,
) -> Result<AgentConversationDetail, AppError> {
    let source = get_conversation_detail(database_path, conversation_id)?.conversation;
    let cloned = create_conversation(
        database_path,
        CreateAgentConversationInput {
            repository_path: source.repository_path,
            binding_id: source.binding_id,
            kind: AgentConversationKind::Cloned,
            title: format!("{} (clone)", source.title),
            parent_conversation_id: Some(source.id.clone()),
        },
    )?;
    append_message(
        database_path,
        AppendAgentMessageInput {
            conversation_id: cloned.id.clone(),
            role: AgentMessageRole::System,
            kind: AgentMessageKind::ProcessReconnected,
            content: format!("Cloned from conversation {}", source.id),
            run_id: None,
            handoff_id: None,
        },
    )?;
    get_conversation_detail(database_path, &cloned.id)
}

pub fn set_conversation_status(
    database_path: &Path,
    conversation_id: &str,
    status: AgentConversationStatus,
) -> Result<AgentConversation, AppError> {
    let connection = open_database(database_path)?;
    let changed = connection
        .execute(
            "UPDATE agent_conversations SET status=?1,updated_at=?2 WHERE id=?3",
            params![
                conversation_status_to_str(&status),
                utc_timestamp(),
                conversation_id
            ],
        )
        .map_err(to_storage_error)?;
    if changed == 0 {
        return Err(AppError::validation(
            "Agent conversation was not found",
            "requested Agent conversation was not found",
        ));
    }
    get_conversation_row(&connection, conversation_id)
}

fn touch_conversation(
    connection: &Connection,
    message: &AgentMessageRecord,
) -> Result<(), AppError> {
    connection
        .execute(
            "UPDATE agent_conversations SET updated_at=?1 WHERE id=?2",
            params![message.created_at, message.conversation_id],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

fn build_message(input: AppendAgentMessageInput, sequence: i64) -> AgentMessageRecord {
    AgentMessageRecord {
        id: unique_id("agent-message"),
        conversation_id: input.conversation_id,
        role: input.role,
        kind: input.kind,
        content: input.content,
        sequence,
        run_id: input.run_id,
        handoff_id: input.handoff_id,
        created_at: utc_timestamp(),
    }
}

fn validate_create_input(input: &CreateAgentConversationInput) -> Result<(), AppError> {
    if input.repository_path.trim().is_empty()
        || input.binding_id.trim().is_empty()
        || input.title.trim().is_empty()
    {
        return Err(AppError::validation(
            "Repository, Agent, and conversation title are required",
            "create_agent_conversation received an empty required field",
        ));
    }
    Ok(())
}

fn validate_message(input: &AppendAgentMessageInput) -> Result<(), AppError> {
    if input.content.trim().is_empty() {
        return Err(AppError::validation(
            "Agent message content is required",
            "append_agent_message received empty content",
        ));
    }
    Ok(())
}
