use serde::{Deserialize, Serialize};

pub const BRANCH_CYCLE_WORKSPACE_STATE_VERSION: u32 = 1;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LoadBranchCycleWorkspaceInput {
    pub repository_path: String,
    pub branch_name: String,
    pub cycle_base_commit: String,
    pub head_commit: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveBranchCycleWorkspaceInput {
    pub repository_path: String,
    pub branch_name: String,
    pub cycle_base_commit: String,
    pub head_commit: String,
    pub state: BranchCycleWorkspaceState,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BranchCycleWorkspaceState {
    pub version: u32,
    pub attribution_assignments: Vec<BranchCycleAttributionAssignment>,
    pub readiness_acknowledgements: Vec<BranchCycleReadinessAcknowledgement>,
    pub commit_plan_adjustments: BranchCycleCommitPlanAdjustments,
}

impl BranchCycleWorkspaceState {
    pub fn empty() -> Self {
        Self {
            version: BRANCH_CYCLE_WORKSPACE_STATE_VERSION,
            ..Self::default()
        }
    }
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BranchCycleAttributionAssignment {
    pub id: String,
    pub file_path: String,
    pub session_id: String,
    pub turn_id: Option<String>,
    pub reason: String,
    pub previous_evidence_level: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BranchCycleReadinessAcknowledgement {
    pub id: String,
    pub finding_id: String,
    pub reason: String,
    pub previous_evidence_level: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BranchCycleCommitPlanAdjustments {
    pub manually_excluded_paths: Vec<String>,
    pub manually_included_paths: Vec<String>,
    pub message_overrides: std::collections::BTreeMap<String, String>,
}

#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct BranchCycleWorkspaceRecord {
    pub repository_path: String,
    pub branch_name: String,
    pub cycle_base_commit: String,
    pub source_head_commit: String,
    pub state: BranchCycleWorkspaceState,
    pub stale: bool,
    pub persisted: bool,
    pub created_at: String,
    pub updated_at: String,
}
