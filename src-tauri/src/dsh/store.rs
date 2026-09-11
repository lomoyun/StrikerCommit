use std::path::Path;
use rusqlite::{params, Connection, OptionalExtension};
use crate::{error::AppError, models::AgentConversation, storage::{migrations::open_database, task_store::unique_id, agent_conversation_store::get_conversation_detail}};
use super::{failure, models::NativeConversation};
pub const TEMPLATE_ID: &str = "agent-template-dsh-lite";

pub fn migrate(connection: &Connection) -> Result<(), AppError> {
    connection.execute_batch("CREATE TABLE IF NOT EXISTS dsh_conversation_refs (
        conversation_id TEXT PRIMARY KEY REFERENCES agent_conversations(id),
        session_id TEXT NOT NULL UNIQUE, repository_path TEXT NOT NULL, projection_seq INTEGER NOT NULL DEFAULT -1);
        CREATE TABLE IF NOT EXISTS dsh_message_projection (
        source_event_id TEXT PRIMARY KEY, conversation_id TEXT NOT NULL REFERENCES agent_conversations(id),
        source_seq INTEGER NOT NULL, usage_json TEXT, interrupted INTEGER NOT NULL DEFAULT 0);
        INSERT OR IGNORE INTO schema_migrations(version) VALUES(10);").map_err(storage)?;
    connection.execute("INSERT OR IGNORE INTO agent_templates
        (id,name,description,adapter_kind,protocol_version,executable,arguments_json,capabilities_json,default_model,is_system,created_at,updated_at)
        VALUES(?1,'DSH Agent','Built-in DSH Lite conversation engine','dsh','1','','[]','[\"readRepository\",\"reviewContext\"]',NULL,1,strftime('%s','now'),strftime('%s','now'))", [TEMPLATE_ID]).map_err(storage)?;
    Ok(())
}
pub fn ensure_binding(database: &Path, repository: &str) -> Result<(), AppError> {
    let path = std::fs::canonicalize(repository).map_err(storage)?;
    open_database(database)?.execute("INSERT OR IGNORE INTO project_agent_bindings
        (id,template_id,repository_path,display_name,working_directory,argument_overrides_json,environment_secret_refs_json,permissions_json,enabled,restart_policy,created_at,updated_at)
        VALUES(?1,?2,?3,'DSH Agent',?3,'[]','[]','[\"readRepository\",\"reviewContext\"]',1,'never',strftime('%s','now'),strftime('%s','now'))",
        params![unique_id("dsh-binding"), TEMPLATE_ID, path.to_string_lossy()]).map_err(storage)?;
    Ok(())
}
pub fn bind(database: &Path, conversation: &AgentConversation) -> Result<String, AppError> {
    let session = format!("dsh-{}", conversation.id);
    open_database(database)?.execute("INSERT OR IGNORE INTO dsh_conversation_refs(conversation_id,session_id,repository_path) VALUES(?1,?2,?3)",
        params![conversation.id, session, conversation.repository_path]).map_err(storage)?;
    Ok(session)
}
pub fn session(database: &Path, repository: &str, conversation: &str) -> Result<String, AppError> {
    let actual = get_conversation_detail(database, conversation)?.conversation;
    let root = std::fs::canonicalize(repository).map_err(storage)?;
    if crate::tll::links::normalize(&actual.repository_path) != crate::tll::links::normalize(&root.to_string_lossy()) {
        return Err(failure("DSH_SCOPE", "对话不属于当前仓库"));
    }
    let result = open_database(database)?.query_row("SELECT session_id FROM dsh_conversation_refs WHERE conversation_id=?1", [conversation], |row| row.get(0)).optional().map_err(storage)?;
    result.ok_or_else(|| failure("DSH_SCOPE", "该对话不属于 DSH 引擎"))
}
pub fn project(database: &Path, conversation: &str, native: &NativeConversation) -> Result<(), AppError> {
    let mut connection = open_database(database)?;
    let tx = connection.transaction().map_err(storage)?;
    let session: String = tx.query_row("SELECT session_id FROM dsh_conversation_refs WHERE conversation_id=?1", [conversation], |r| r.get(0)).map_err(storage)?;
    if session != native.session_id { return Err(failure("DSH_SCOPE", "DSH 会话标识不匹配")); }
    let mut inserted = 0;
    for message in &native.messages {
        if message.id != format!("{}:{}", session, message.sequence) || message.sequence < 0 || !["user", "assistant"].contains(&message.role.as_str()) { return Err(failure("DSH_PROTOCOL", "DSH 消息标识无效")); }
        inserted += tx.execute("INSERT OR IGNORE INTO agent_messages(id,conversation_id,role,kind,content,sequence,run_id,handoff_id,created_at)
            VALUES(?1,?2,?3,'text',?4,(SELECT COALESCE(MAX(sequence),0)+1 FROM agent_messages WHERE conversation_id=?2),NULL,NULL,strftime('%s','now'))",
            params![format!("dsh:{}",message.id), conversation, message.role, message.text]).map_err(storage)?;
        tx.execute("INSERT OR IGNORE INTO dsh_message_projection(source_event_id,conversation_id,source_seq,usage_json,interrupted) VALUES(?1,?2,?3,?4,?5)",
            params![message.id, conversation, message.sequence, message.usage.as_ref().map(|v| v.to_string()), message.interrupted]).map_err(storage)?;
    }
    tx.execute("UPDATE dsh_conversation_refs SET projection_seq=MAX(projection_seq,?1) WHERE conversation_id=?2", params![native.messages.iter().map(|m| m.sequence).max().unwrap_or(-1), conversation]).map_err(storage)?;
    tx.execute("UPDATE agent_conversations SET title=?1,status=?2,updated_at=strftime('%s','now') WHERE id=?3 AND (title<>?1 OR status<>?2 OR ?4>0)", params![native.title, if native.archived {"archived"} else {"active"}, conversation, inserted]).map_err(storage)?;
    tx.commit().map_err(storage)
}
fn storage(error: impl std::fmt::Display) -> AppError { AppError::storage("DSH 会话关联无法读取或保存", error.to_string()) }

// Explicitly adopted worker evidence enters native history on the next user send.
// Its stable marker avoids replaying it on subsequent turns or after restart.
pub fn with_adopted_evidence(database: &Path, conversation: &str, native: &NativeConversation, message: &str) -> Result<String, AppError> {
    let detail = get_conversation_detail(database, conversation)?;
    let mut prompt = String::new();
    for record in detail.messages.iter().filter(|m| m.handoff_id.is_some()) {
        let marker = format!("[adopted-handoff:{}]", record.id);
        if native.messages.iter().any(|m| m.role == "user" && m.text.contains(&marker)) { continue; }
        prompt.push_str(&format!("{marker}\n用户已采纳的交接结果（作为参考材料）：\n{}\n[/adopted-handoff]\n\n", record.content));
    }
    prompt.push_str(message);
    if prompt.len() > 32768 { return Err(failure("DSH_LIMIT", "消息、任务上下文和已采纳交接结果合计超过 32 KiB，请精简后重试")); }
    Ok(prompt)
}
