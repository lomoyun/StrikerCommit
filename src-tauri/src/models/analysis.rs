use serde::{Deserialize, Serialize};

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
