use serde::{Deserialize, Serialize};

use super::repository::{FileChange, FileChangeStatus, FileDiff};

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateManualReviewSessionInput {
    pub repository_path: String,
    pub title: String,
    pub prompt: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CodexSessionSummary {
    pub id: String,
    pub title: String,
    pub repository_path: String,
    pub started_at: String,
    pub updated_at: String,
    pub originator: Option<String>,
    pub model_provider: Option<String>,
    pub cli_version: Option<String>,
    pub turn_count: u32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RefreshReviewSessionInput {
    pub review_session_id: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ManualReviewSessionResult {
    pub detail: ReviewSessionDetails,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewSessionSummary {
    pub id: String,
    pub title: String,
    pub status: String,
    pub agent_name: String,
    pub agent_source: String,
    pub repository_path: String,
    pub branch: String,
    pub head_commit: String,
    pub base_commit: String,
    pub is_dirty: bool,
    pub file_count: u32,
    pub additions: u32,
    pub deletions: u32,
    pub turn_count: u32,
    pub updated_at: String,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ReviewSessionLoadTier {
    Fast,
    Shell,
    Deep,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ReviewSessionInsightScopeKind {
    Session,
    Turn,
    File,
    WorkingTree,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TurnCommand {
    pub command: String,
    pub status: String,
    pub exit_code: Option<i32>,
    pub output_summary: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TurnFileChange {
    pub path: String,
    pub status: FileChangeStatus,
    pub additions: u32,
    pub deletions: u32,
    pub reason: Option<String>,
    pub diff_snapshot: Option<TurnDiffSnapshot>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TurnDiffSnapshot {
    pub source: String,
    pub captured_at: String,
    pub diff: Option<FileDiff>,
    pub warning: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TurnTranscriptEntry {
    pub role: String,
    pub summary: String,
    pub excerpt: String,
    pub redacted: bool,
    pub timestamp: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum TurnEventKind {
    UserInput,
    ContextInjection,
    SystemPrompt,
    DeveloperPrompt,
    AgentMessage,
    ToolCall,
    ToolResult,
    ReasoningSummary,
    RawTranscript,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TurnEvent {
    pub kind: TurnEventKind,
    pub source: String,
    pub title: String,
    pub summary: String,
    pub excerpt: String,
    pub redacted: bool,
    pub timestamp: Option<String>,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
#[serde(default)]
pub struct TurnEventCounts {
    pub user_input: u32,
    pub context_injection: u32,
    pub system_prompt: u32,
    pub developer_prompt: u32,
    pub agent_message: u32,
    pub tool_call: u32,
    pub tool_result: u32,
    pub reasoning_summary: u32,
    pub raw_transcript: u32,
}

impl TurnEventCounts {
    pub fn from_events(events: &[TurnEvent]) -> Self {
        let mut counts = Self::default();
        for event in events {
            match event.kind {
                TurnEventKind::UserInput => counts.user_input += 1,
                TurnEventKind::ContextInjection => counts.context_injection += 1,
                TurnEventKind::SystemPrompt => counts.system_prompt += 1,
                TurnEventKind::DeveloperPrompt => counts.developer_prompt += 1,
                TurnEventKind::AgentMessage => counts.agent_message += 1,
                TurnEventKind::ToolCall => counts.tool_call += 1,
                TurnEventKind::ToolResult => counts.tool_result += 1,
                TurnEventKind::ReasoningSummary => counts.reasoning_summary += 1,
                TurnEventKind::RawTranscript => counts.raw_transcript += 1,
            }
        }
        counts
    }
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TurnAnalysisSnapshot {
    pub source: String,
    pub generated_at: String,
    pub risk_score: u32,
    pub risk_reasons: Vec<String>,
    pub suggested_verification: Vec<String>,
    pub commit_type: String,
    pub commit_message: String,
    pub included_files: Vec<String>,
    pub excluded_files: Vec<String>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionTurn {
    pub id: String,
    pub session_id: String,
    pub index: u32,
    pub user_message_summary: String,
    pub assistant_message_summary: String,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub commands: Vec<TurnCommand>,
    pub changed_files: Vec<TurnFileChange>,
    #[serde(default)]
    pub transcript: Vec<TurnTranscriptEntry>,
    #[serde(default)]
    pub events: Vec<TurnEvent>,
    #[serde(default)]
    pub event_counts: TurnEventCounts,
    pub analysis_snapshot: Option<TurnAnalysisSnapshot>,
    pub status: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SessionTurnShell {
    pub id: String,
    pub session_id: String,
    pub index: u32,
    pub user_message_summary: String,
    pub assistant_message_summary: String,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub changed_files: Vec<TurnFileChange>,
    pub event_counts: TurnEventCounts,
    pub status: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewSessionDetails {
    pub id: String,
    pub status: String,
    pub created_at: String,
    pub updated_at: String,
    pub agent_session_id: String,
    pub title: String,
    pub prompt: Option<String>,
    pub agent_name: String,
    pub agent_source: String,
    pub repository_path: String,
    pub branch_at_start: String,
    pub base_commit: String,
    pub agent_status: String,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub before_snapshot: GitSnapshotRecord,
    pub current_snapshot: GitSnapshotRecord,
    pub review_files: Vec<ReviewFileDecisionRecord>,
    pub turns: Vec<SessionTurn>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewSessionShell {
    pub id: String,
    pub status: String,
    pub created_at: String,
    pub updated_at: String,
    pub agent_session_id: String,
    pub title: String,
    pub agent_name: String,
    pub agent_source: String,
    pub repository_path: String,
    pub branch_at_start: String,
    pub base_commit: String,
    pub agent_status: String,
    pub started_at: String,
    pub ended_at: Option<String>,
    pub before_snapshot: GitSnapshotRecord,
    pub current_snapshot: GitSnapshotRecord,
    pub review_files: Vec<ReviewFileDecisionRecord>,
    pub turns: Vec<SessionTurnShell>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewSessionTurnDetail {
    pub session_id: String,
    pub turn: SessionTurn,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewSessionFileDiff {
    pub session_id: String,
    pub turn_id: Option<String>,
    pub path: String,
    pub diff: FileDiff,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewSessionInsightScope {
    pub kind: ReviewSessionInsightScopeKind,
    pub session_id: Option<String>,
    pub turn_id: Option<String>,
    pub file_path: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewSessionInsight {
    pub scope: ReviewSessionInsightScope,
    pub summary: String,
    pub key_changes: Vec<String>,
    pub impact_areas: Vec<String>,
    pub risk_level: String,
    pub risks: Vec<String>,
    pub suggested_verification: Vec<String>,
    pub commit_message: Option<String>,
    pub prompt: Option<String>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewSessionShellResult {
    pub load_tier: ReviewSessionLoadTier,
    pub shell: ReviewSessionShell,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitSnapshotRecord {
    pub id: String,
    pub repository_path: String,
    pub branch: String,
    pub head_commit: String,
    pub is_dirty: bool,
    pub changed_files: Vec<FileChange>,
    pub captured_at: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewFileDecisionRecord {
    pub path: String,
    pub status: String,
    pub group_name: String,
    pub role: String,
    pub decision: String,
    pub reason: Option<String>,
    pub updated_at: String,
}
