use std::{path::PathBuf, sync::Arc, time::Duration};
use serde_json::{json, Value};
use tauri::ipc::Channel;
use tokio_util::sync::CancellationToken;
use crate::{error::AppError, models::*, agent::runtime::AgentWorkspaceRuntime,
    chat::{adw_tools::{AdwToolRegistry, ToolScope}, tools::{ToolCall, ToolRegistry}},
    storage::{agent_conversation_store, agent_registry_store, agent_execution_store as execution, agent_handoff_store}};
use super::{client::{Client, decode}, commands::parse, failure, store};

pub async fn start(database: PathBuf, input: StartAgentRunInput, channel: Channel<AgentRunEvent>, client: Arc<Client>, agents: Arc<AgentWorkspaceRuntime>, review_session: Option<String>, turn: Option<String>) -> Result<AgentRun, AppError> {
    let conversation = agent_conversation_store::get_conversation_detail(&database, &input.conversation_id)?.conversation;
    let binding = agent_registry_store::get_binding(&database, &input.binding_id)?;
    if binding.template_id != store::TEMPLATE_ID || conversation.binding_id != binding.id || !binding.enabled {
        return Err(failure("DSH_SCOPE", "Agent 与对话不匹配或已禁用"));
    }
    if input.message.trim().is_empty() || input.message.len() > 32768 { return Err(failure("DSH_LIMIT", "消息和上下文合计上限为 32 KiB")); }
    let session = store::session(&database, &conversation.repository_path, &conversation.id)?;
    let native = parse(client.request("conversationOpen", json!({"sessionId":session})).await?)?;
    if !native.read_only_reason.is_empty() { return Err(failure("DSH_READ_ONLY", &native.read_only_reason)); }
    let prompt = store::with_adopted_evidence(&database, &conversation.id, &native, &input.message)?;
    let title_hint = input.message.rsplit_once("\n\nUser request:\n").map(|(_, text)|text).unwrap_or(&input.message).trim().chars().take(60).collect::<String>();
    let tools = AdwToolRegistry::new(ToolScope::new(Some(PathBuf::from(&conversation.repository_path)), database.clone(), review_session, turn)?);
    let definitions: Vec<Value> = tools.list_definitions().into_iter().map(|tool| json!({"name":tool.name,"description":tool.description,
        "parameters":serde_json::from_str::<Value>(&tool.input_schema_json).unwrap_or(json!({"type":"object"}))})).collect();
    let mut limits = input.limits.unwrap_or(AgentRunLimits { timeout_ms:180000, max_output_chars:64000 });
    limits.timeout_ms = limits.timeout_ms.clamp(1000,180000); limits.max_output_chars = limits.max_output_chars.clamp(1000,128000);
    let run = execution::create_run(&database, &conversation.id, &input.message, limits)?;
    let running = execution::update_run_status(&database, &run.id, AgentRunStatus::Running, None)?;
    let cancel = CancellationToken::new(); agents.register_cancel(&run.id, cancel.clone())?;
    let receiver = client.begin(&run.id, "run", json!({"sessionId":session,"prompt":prompt,"titleHint":title_hint,"tools":definitions,"timeoutMs":run.limits.timeout_ms})).await;
    let receiver = match receiver { Ok(value)=>value, Err(error)=>{ agents.finish(&run.id); let _ = execution::update_run_status(&database,&run.id,AgentRunStatus::Failed,Some(&error.message)); return Err(error); } };
    let work = RunWork { database, run: running.clone(), channel, client, agents, cancel, tools };
    tauri::async_runtime::spawn(work.consume(receiver)); Ok(running)
}
struct RunWork { database:PathBuf, run:AgentRun, channel:Channel<AgentRunEvent>, client:Arc<Client>, agents:Arc<AgentWorkspaceRuntime>, cancel:CancellationToken, tools:AdwToolRegistry }
impl RunWork {
    async fn consume(self, mut receiver: tokio::sync::mpsc::Receiver<Value>) {
        let mut canceled = false; let mut chars = 0; let mut tool_calls = 0;
        let deadline = tokio::time::sleep(Duration::from_millis(self.run.limits.timeout_ms + 5000)); tokio::pin!(deadline);
        loop {
            tokio::select! {
                _ = self.cancel.cancelled(), if !canceled => { canceled=true; deadline.as_mut().reset(tokio::time::Instant::now()+Duration::from_secs(5)); let _ = self.client.send("cancel","cancel",json!({"requestId":self.run.id})).await; },
                _ = &mut deadline => { self.client.stop(); self.fail("DSH_TIMEOUT","DSH 运行已停止；请恢复历史确认执行结果"); break; },
                value = receiver.recv() => {
                    let Some(value) = value else { self.fail("DSH_CLOSED","DSH 已断开；请打开历史确认结果后再发送"); break; };
                    if let Some(event) = value.get("event") {
                        match event["kind"].as_str() {
                            Some("delta") => { let text=event["text"].as_str().unwrap_or(""); chars += text.chars().count();
                                if chars > self.run.limits.max_output_chars && !canceled { canceled=true; deadline.as_mut().reset(tokio::time::Instant::now()+Duration::from_secs(5)); let _ = self.client.send("cancel","cancel",json!({"requestId":self.run.id})).await; }
                                else if !canceled { let _ = self.channel.send(AgentRunEvent::MessageDelta { run_id:self.run.id.clone(),conversation_id:self.run.conversation_id.clone(),text:text.into() }); }
                            },
                            Some("tool") => { tool_calls+=1; self.tool(event, tool_calls).await; },
                            _ => { self.client.stop(); self.fail("DSH_PROTOCOL","未知 DSH 事件"); break; }
                        }
                    } else { match decode(value).and_then(parse) { Ok(native)=>self.complete(native,canceled), Err(error)=>self.fail(&error.code,&error.message) }; break; }
                }
            }
        }
        self.client.forget(&self.run.id); self.agents.finish(&self.run.id);
    }
    async fn tool(&self, event:&Value, calls:usize) {
        let id = event["toolId"].as_str().unwrap_or(""); let name = event["name"].as_str().unwrap_or("");
        let allowed = self.tools.list_definitions().iter().any(|tool| tool.name == name);
        let result = if calls > 8 || !allowed { json!({"error":"Tool is unavailable or its call budget was exceeded"}) } else {
            let result = self.tools.execute(&ToolCall::new(id,name,event["arguments"].to_string()));
            json!({"content":result.content,"data":result.structured_json.and_then(|s|serde_json::from_str::<Value>(&s).ok()),"warning":result.warning})
        };
        let _ = self.channel.send(AgentRunEvent::ToolActivity { run_id:self.run.id.clone(),name:name.into(),status:"completed".into(),summary:"Read-only workspace query".into() });
        let _ = self.client.send(&format!("tool-{id}"),"toolResult",json!({"toolId":id,"result":result})).await;
    }
    fn complete(&self, native:super::models::NativeConversation, canceled:bool) {
        if let Err(error) = store::project(&self.database,&self.run.conversation_id,&native) { self.fail(&error.code,&error.message); return; }
        let status = if canceled || native.outcome.as_deref()==Some("canceled") { AgentRunStatus::Canceled } else if native.outcome.as_deref()==Some("completed") { AgentRunStatus::Completed } else { AgentRunStatus::Failed };
        let text = native.messages.iter().rev().find(|m|m.role=="assistant").map(|m|m.text.clone()).unwrap_or_default();
        if let Ok(run) = execution::update_run_status(&self.database,&self.run.id,status,Some(&text)) {
            let handoff_status = match run.status { AgentRunStatus::Completed=>AgentHandoffStatus::Completed, AgentRunStatus::Canceled=>AgentHandoffStatus::Canceled, _=>AgentHandoffStatus::Failed };
            let _ = agent_handoff_store::finish_handoff_for_run(&self.database,&run.id,handoff_status,run.result_summary.as_deref());
            let _ = self.channel.send(AgentRunEvent::Completed { run, full_text:text });
        }
    }
    fn fail(&self, code:&str, message:&str) {
        let _ = execution::update_run_status(&self.database,&self.run.id,AgentRunStatus::Failed,Some(message));
        let _ = agent_handoff_store::finish_handoff_for_run(&self.database,&self.run.id,AgentHandoffStatus::Failed,Some(message));
        let _ = self.channel.send(AgentRunEvent::Error { run_id:Some(self.run.id.clone()),code:code.into(),message:message.into(),recoverable:true });
    }
}
