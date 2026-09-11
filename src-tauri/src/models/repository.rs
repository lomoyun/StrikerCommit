use serde::{Deserialize, Serialize};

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

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitVisualization {
    pub repository_path: String,
    pub current_branch: String,
    pub head_commit: String,
    pub upstream_branch: Option<String>,
    pub ahead: u32,
    pub behind: u32,
    pub is_dirty: bool,
    pub branches: Vec<GitBranchRef>,
    pub lanes: Vec<GitLane>,
    pub recent_commits: Vec<GitCommitNode>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitBranchLog {
    pub branch_name: String,
    pub commits: Vec<GitCommitNode>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BranchCycleInput {
    pub repository_path: String,
    pub branch_name: String,
    pub assigned_base_commit: Option<String>,
    pub captured_base_commit: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitBranchCycle {
    pub branch_name: String,
    pub upstream_branch: Option<String>,
    pub base_commit: String,
    pub base_source: BranchCycleBaseSource,
    pub head_commit: String,
    pub is_dirty: bool,
    pub commits: Vec<BranchCycleCommit>,
    pub warnings: Vec<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum BranchCycleBaseSource {
    MergeBase,
    Captured,
    Assigned,
    CurrentHead,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BranchCycleCommit {
    #[serde(flatten)]
    pub commit: GitCommitNode,
    pub changed_files: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitBranchRef {
    pub name: String,
    pub short_commit: String,
    pub is_current: bool,
    pub is_remote: bool,
    pub upstream: Option<String>,
    pub color_index: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitLane {
    pub id: String,
    pub title: String,
    pub kind: GitLaneKind,
    pub file_count: u32,
    pub additions: u32,
    pub deletions: u32,
    pub files: Vec<GitVisualFile>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum GitLaneKind {
    Task,
    Related,
    Debug,
    Temp,
    Untracked,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitVisualFile {
    pub path: String,
    pub status: FileChangeStatus,
    pub index_state: String,
    pub worktree_state: String,
    pub additions: u32,
    pub deletions: u32,
    pub is_binary: bool,
    pub lane_id: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GitCommitNode {
    pub hash: String,
    pub short_hash: String,
    pub parent_hashes: Vec<String>,
    pub subject: String,
    pub author: String,
    pub timestamp: String,
    pub refs: Vec<String>,
    pub branch_refs: Vec<String>,
    pub color_index: u32,
    pub is_head: bool,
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

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileDiff {
    pub path: String,
    pub kind: FileDiffKind,
    pub hunks: Vec<DiffHunk>,
    pub warning: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum FileDiffKind {
    Text,
    Binary,
    TooLarge,
    Unavailable,
}

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiffHunk {
    pub header: String,
    pub lines: Vec<String>,
}
