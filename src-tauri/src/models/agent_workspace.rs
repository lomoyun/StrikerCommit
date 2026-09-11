use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentTemplate {
    pub id: String,
    pub name: String,
    pub description: String,
    pub adapter_kind: String,
    pub protocol_version: String,
    pub executable: String,
    pub arguments: Vec<String>,
    pub capabilities: Vec<String>,
    pub default_model: Option<String>,
    pub is_system: bool,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CreateAgentTemplateInput {
    pub name: String,
    pub description: String,
    pub executable: String,
    #[serde(default)]
    pub arguments: Vec<String>,
    #[serde(default)]
    pub capabilities: Vec<String>,
    pub default_model: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateAgentTemplateInput {
    pub id: String,
    pub name: String,
    pub description: String,
    pub executable: String,
    #[serde(default)]
    pub arguments: Vec<String>,
    #[serde(default)]
    pub capabilities: Vec<String>,
    pub default_model: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AgentRestartPolicy {
    Never,
    OnFailure,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectAgentBinding {
    pub id: String,
    pub template_id: String,
    pub repository_path: String,
    pub display_name: String,
    pub working_directory: String,
    pub argument_overrides: Vec<String>,
    pub environment_secret_refs: Vec<String>,
    pub permissions: Vec<String>,
    pub enabled: bool,
    pub restart_policy: AgentRestartPolicy,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct UpsertProjectAgentBindingInput {
    pub id: Option<String>,
    pub template_id: String,
    pub repository_path: String,
    pub display_name: String,
    pub working_directory: String,
    #[serde(default)]
    pub argument_overrides: Vec<String>,
    #[serde(default)]
    pub environment_secret_refs: Vec<String>,
    #[serde(default)]
    pub permissions: Vec<String>,
    pub enabled: bool,
    pub restart_policy: AgentRestartPolicy,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AgentProcessStatus {
    Starting,
    Idle,
    Running,
    Waiting,
    Failed,
    Stopped,
    Interrupted,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentProcess {
    pub id: String,
    pub binding_id: String,
    pub pid: Option<u32>,
    pub status: AgentProcessStatus,
    pub protocol_version: Option<String>,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub exit_code: Option<i32>,
    pub stop_reason: Option<String>,
    pub last_heartbeat_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AgentConversationKind {
    Orchestrator,
    Direct,
    Cloned,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AgentConversationStatus {
    Active,
    ReadOnly,
    Archived,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentConversation {
    pub id: String,
    pub repository_path: String,
    pub binding_id: String,
    pub kind: AgentConversationKind,
    pub title: String,
    pub status: AgentConversationStatus,
    pub parent_conversation_id: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CreateAgentConversationInput {
    pub repository_path: String,
    pub binding_id: String,
    pub kind: AgentConversationKind,
    pub title: String,
    pub parent_conversation_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AgentMessageRole {
    User,
    Assistant,
    System,
    Agent,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AgentMessageKind {
    Text,
    ProcessReconnected,
    Handoff,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentMessageRecord {
    pub id: String,
    pub conversation_id: String,
    pub role: AgentMessageRole,
    pub kind: AgentMessageKind,
    pub content: String,
    pub sequence: i64,
    pub run_id: Option<String>,
    pub handoff_id: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentConversationDetail {
    pub conversation: AgentConversation,
    pub messages: Vec<AgentMessageRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppendAgentMessageInput {
    pub conversation_id: String,
    pub role: AgentMessageRole,
    pub kind: AgentMessageKind,
    pub content: String,
    pub run_id: Option<String>,
    pub handoff_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AgentRunStatus {
    Pending,
    Running,
    Waiting,
    Completed,
    Failed,
    Canceled,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentRunLimits {
    pub timeout_ms: u64,
    pub max_output_chars: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentRun {
    pub id: String,
    pub conversation_id: String,
    pub binding_id: String,
    pub process_id: Option<String>,
    pub status: AgentRunStatus,
    pub input: String,
    pub limits: AgentRunLimits,
    pub result_summary: Option<String>,
    pub stop_reason: Option<String>,
    pub started_at: String,
    pub ended_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum AgentHandoffStatus {
    Proposed,
    Confirmed,
    Running,
    Completed,
    Failed,
    Canceled,
    Rejected,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentHandoff {
    pub id: String,
    pub source_conversation_id: String,
    pub target_binding_id: String,
    pub target_conversation_id: Option<String>,
    pub run_id: Option<String>,
    pub task: String,
    pub context_references: Vec<String>,
    pub status: AgentHandoffStatus,
    pub result_summary: Option<String>,
    pub artifact_references: Vec<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ProposeAgentHandoffInput {
    pub source_conversation_id: String,
    pub target_binding_id: String,
    pub task: String,
    #[serde(default)]
    pub context_references: Vec<String>,
}
