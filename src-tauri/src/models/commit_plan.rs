use serde::{Deserialize, Serialize};

use super::FileChangeStatus;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GenerateCommitPlanInput {
    pub files: Vec<CommitPlanFileInput>,
    pub turns: Vec<CommitPlanTurnInput>,
    pub risk_level: CommitPlanRiskLevel,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitPlanFileInput {
    pub path: String,
    pub status: FileChangeStatus,
    pub group: CommitPlanFileGroup,
    pub role: CommitPlanFileRole,
    pub decision: CommitPlanFileDecision,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CommitPlanTurnInput {
    pub id: String,
    pub changed_files: Vec<String>,
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CommitPlanRiskLevel {
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CommitPlanFileGroup {
    Task,
    Related,
    Debug,
    Temp,
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CommitPlanFileRole {
    CoreChange,
    Test,
    Config,
    Doc,
    Generated,
    Unknown,
}

#[derive(Debug, Clone, Copy, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum CommitPlanFileDecision {
    Pending,
    Keep,
    StageCandidate,
    Ignore,
    DeleteCandidate,
    ExcludeFromCommit,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CommitPlan {
    pub id: String,
    pub version: u32,
    pub proposals: Vec<CommitPlanProposal>,
    pub excluded_files: Vec<CommitPlanExcludedFile>,
    pub review_checks: Vec<CommitPlanReviewCheck>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CommitPlanProposal {
    pub id: String,
    #[serde(rename = "type")]
    pub proposal_type: CommitPlanProposalType,
    pub message: String,
    pub files: Vec<String>,
    pub reason: String,
    pub source_turn_ids: Vec<String>,
    pub evidence_level: CommitPlanEvidenceLevel,
    pub confidence: CommitPlanConfidence,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CommitPlanExcludedFile {
    pub path: String,
    pub reason: String,
    pub source_turn_ids: Vec<String>,
    pub evidence_level: CommitPlanEvidenceLevel,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CommitPlanReviewCheck {
    pub id: String,
    pub status: CommitPlanCheckStatus,
    pub reason: String,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CommitPlanProposalType {
    Feat,
    Fix,
    Test,
    Docs,
    Chore,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CommitPlanEvidenceLevel {
    Scanned,
    Captured,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CommitPlanConfidence {
    Low,
    Medium,
    High,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CommitPlanCheckStatus {
    Passed,
    Warning,
}
