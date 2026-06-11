use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppHealth {
    pub app_name: String,
    pub version: String,
    pub runtime: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepositoryStatus {
    pub path: String,
    pub branch: String,
    pub head: String,
    pub is_dirty: bool,
    pub scan_started_at: String,
    pub scan_duration_ms: u128,
    pub changes: Vec<FileChange>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileChange {
    pub path: String,
    pub status: FileChangeStatus,
    pub is_binary: bool,
    pub additions: u32,
    pub deletions: u32,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum FileChangeStatus {
    Modified,
    Added,
    Deleted,
    Untracked,
    Renamed,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileDiff {
    pub path: String,
    pub kind: FileDiffKind,
    pub hunks: Vec<DiffHunk>,
    pub warning: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum FileDiffKind {
    Text,
    Binary,
    TooLarge,
    Unavailable,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiffHunk {
    pub header: String,
    pub lines: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    pub status: TaskStatus,
    pub created_at: String,
    pub updated_at: String,
    pub archived_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum TaskStatus {
    Active,
    Archived,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskInput {
    pub title: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskSnapshot {
    pub task_id: String,
    pub repository_path: String,
    pub branch: String,
    pub prompt: Option<String>,
    pub summary: Option<String>,
    pub change_stats: ChangeStats,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateTaskSnapshotInput {
    pub task_id: String,
    pub repository_path: String,
    pub branch: String,
    pub prompt: Option<String>,
    pub summary: Option<String>,
    pub change_stats: ChangeStats,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangeStats {
    pub changed_files: u32,
    pub additions: u32,
    pub deletions: u32,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerateSummaryInput {
    pub repository_path: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SummaryMode {
    Ai,
    Rules,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct SummaryResult {
    pub mode: SummaryMode,
    pub main_changes: Vec<String>,
    pub possible_impact: Vec<String>,
    pub suggested_verification: Vec<String>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeCleanupInput {
    pub repository_path: String,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CleanupSuggestion {
    pub path: String,
    pub category: CleanupCategory,
    pub action: CleanupAction,
    pub reason: String,
    pub requires_confirmation: bool,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CleanupCategory {
    Debug,
    Temp,
    Cache,
    Log,
    BuildArtifact,
    Untracked,
    Other,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CleanupAction {
    Commit,
    Review,
    Delete,
    Ignore,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerateCommitSuggestionInput {
    pub repository_path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitSuggestion {
    #[serde(rename = "type")]
    pub commit_type: String,
    pub message: String,
    pub body: Option<String>,
    pub split_suggestions: Vec<String>,
    pub confidence: f32,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateManualReviewSessionInput {
    pub repository_path: String,
    pub title: String,
    pub prompt: Option<String>,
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
    pub repository_path: String,
    pub branch: String,
    pub head_commit: String,
    pub is_dirty: bool,
    pub file_count: u32,
    pub additions: u32,
    pub deletions: u32,
    pub updated_at: String,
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
