use rusqlite::{params, Connection, OptionalExtension};

use crate::error::AppError;
use crate::models::{
    AgentConversation, AgentConversationKind, AgentConversationStatus, AgentMessageKind,
    AgentMessageRecord, AgentMessageRole,
};
use crate::storage::agent_values::to_storage_error;

pub(super) fn insert_conversation(
    connection: &Connection,
    conversation: &AgentConversation,
) -> Result<(), AppError> {
    connection
        .execute(
            "INSERT INTO agent_conversations
             (id,repository_path,binding_id,kind,title,status,parent_conversation_id,
              created_at,updated_at) VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
            params![
                conversation.id,
                conversation.repository_path,
                conversation.binding_id,
                conversation_kind_to_str(&conversation.kind),
                conversation.title,
                conversation_status_to_str(&conversation.status),
                conversation.parent_conversation_id,
                conversation.created_at,
                conversation.updated_at
            ],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

pub(super) fn insert_message(
    connection: &Connection,
    message: &AgentMessageRecord,
) -> Result<(), AppError> {
    connection
        .execute(
            "INSERT INTO agent_messages
             (id,conversation_id,role,kind,content,sequence,run_id,handoff_id,created_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9)",
            params![
                message.id,
                message.conversation_id,
                message_role_to_str(&message.role),
                message_kind_to_str(&message.kind),
                message.content,
                message.sequence,
                message.run_id,
                message.handoff_id,
                message.created_at
            ],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

pub(super) fn get_conversation_row(
    connection: &Connection,
    conversation_id: &str,
) -> Result<AgentConversation, AppError> {
    connection
        .query_row(
            "SELECT id,repository_path,binding_id,kind,title,status,parent_conversation_id,
             created_at,updated_at FROM agent_conversations WHERE id=?1",
            params![conversation_id],
            map_conversation,
        )
        .optional()
        .map_err(to_storage_error)?
        .ok_or_else(|| {
            AppError::validation(
                "Agent conversation was not found",
                "requested Agent conversation was not found",
            )
        })
}

pub(super) fn list_conversation_rows(
    connection: &Connection,
    repository_path: &str,
    binding_id: Option<&str>,
) -> Result<Vec<AgentConversation>, AppError> {
    let mut statement = connection
        .prepare(conversation_list_sql(binding_id.is_some()))
        .map_err(to_storage_error)?;
    let rows = match binding_id {
        Some(id) => statement.query_map(params![repository_path, id], map_conversation),
        None => statement.query_map(params![repository_path], map_conversation),
    }
    .map_err(to_storage_error)?
    .collect::<Result<Vec<_>, _>>()
    .map_err(to_storage_error)?;
    Ok(rows)
}

pub(super) fn list_message_rows(
    connection: &Connection,
    conversation_id: &str,
) -> Result<Vec<AgentMessageRecord>, AppError> {
    let mut statement = connection
        .prepare(
            "SELECT id,conversation_id,role,kind,content,sequence,run_id,handoff_id,created_at
             FROM agent_messages WHERE conversation_id=?1 ORDER BY sequence ASC",
        )
        .map_err(to_storage_error)?;
    let messages = statement
        .query_map(params![conversation_id], map_message)
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;
    Ok(messages)
}

pub(super) fn next_sequence(
    connection: &Connection,
    conversation_id: &str,
) -> Result<i64, AppError> {
    connection
        .query_row(
            "SELECT COALESCE(MAX(sequence),0)+1 FROM agent_messages WHERE conversation_id=?1",
            params![conversation_id],
            |row| row.get(0),
        )
        .map_err(to_storage_error)
}

fn map_conversation(row: &rusqlite::Row<'_>) -> rusqlite::Result<AgentConversation> {
    let kind: String = row.get(3)?;
    let status: String = row.get(5)?;
    Ok(AgentConversation {
        id: row.get(0)?,
        repository_path: row.get(1)?,
        binding_id: row.get(2)?,
        kind: conversation_kind_from_str(&kind),
        title: row.get(4)?,
        status: conversation_status_from_str(&status),
        parent_conversation_id: row.get(6)?,
        created_at: row.get(7)?,
        updated_at: row.get(8)?,
    })
}

fn map_message(row: &rusqlite::Row<'_>) -> rusqlite::Result<AgentMessageRecord> {
    let role: String = row.get(2)?;
    let kind: String = row.get(3)?;
    Ok(AgentMessageRecord {
        id: row.get(0)?,
        conversation_id: row.get(1)?,
        role: message_role_from_str(&role),
        kind: message_kind_from_str(&kind),
        content: row.get(4)?,
        sequence: row.get(5)?,
        run_id: row.get(6)?,
        handoff_id: row.get(7)?,
        created_at: row.get(8)?,
    })
}

fn conversation_list_sql(filtered: bool) -> &'static str {
    if filtered {
        "SELECT id,repository_path,binding_id,kind,title,status,parent_conversation_id,
         created_at,updated_at FROM agent_conversations
         WHERE repository_path=?1 AND binding_id=?2 ORDER BY updated_at DESC"
    } else {
        "SELECT id,repository_path,binding_id,kind,title,status,parent_conversation_id,
         created_at,updated_at FROM agent_conversations
         WHERE repository_path=?1 ORDER BY updated_at DESC"
    }
}

fn conversation_kind_to_str(kind: &AgentConversationKind) -> &'static str {
    match kind {
        AgentConversationKind::Orchestrator => "orchestrator",
        AgentConversationKind::Direct => "direct",
        AgentConversationKind::Cloned => "cloned",
    }
}

fn conversation_kind_from_str(value: &str) -> AgentConversationKind {
    match value {
        "orchestrator" => AgentConversationKind::Orchestrator,
        "cloned" => AgentConversationKind::Cloned,
        _ => AgentConversationKind::Direct,
    }
}

pub(super) fn conversation_status_to_str(status: &AgentConversationStatus) -> &'static str {
    match status {
        AgentConversationStatus::Active => "active",
        AgentConversationStatus::ReadOnly => "readOnly",
        AgentConversationStatus::Archived => "archived",
    }
}

fn conversation_status_from_str(value: &str) -> AgentConversationStatus {
    match value {
        "readOnly" => AgentConversationStatus::ReadOnly,
        "archived" => AgentConversationStatus::Archived,
        _ => AgentConversationStatus::Active,
    }
}

fn message_role_to_str(role: &AgentMessageRole) -> &'static str {
    match role {
        AgentMessageRole::User => "user",
        AgentMessageRole::Assistant => "assistant",
        AgentMessageRole::System => "system",
        AgentMessageRole::Agent => "agent",
    }
}

fn message_role_from_str(value: &str) -> AgentMessageRole {
    match value {
        "assistant" => AgentMessageRole::Assistant,
        "system" => AgentMessageRole::System,
        "agent" => AgentMessageRole::Agent,
        _ => AgentMessageRole::User,
    }
}

fn message_kind_to_str(kind: &AgentMessageKind) -> &'static str {
    match kind {
        AgentMessageKind::Text => "text",
        AgentMessageKind::ProcessReconnected => "processReconnected",
        AgentMessageKind::Handoff => "handoff",
        AgentMessageKind::Error => "error",
    }
}

fn message_kind_from_str(value: &str) -> AgentMessageKind {
    match value {
        "processReconnected" => AgentMessageKind::ProcessReconnected,
        "handoff" => AgentMessageKind::Handoff,
        "error" => AgentMessageKind::Error,
        _ => AgentMessageKind::Text,
    }
}
