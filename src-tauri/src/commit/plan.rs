use crate::models::{
    CommitPlan, CommitPlanCheckStatus, CommitPlanExcludedFile, CommitPlanProposal,
    CommitPlanReviewCheck, CommitPlanRiskLevel, GenerateCommitPlanInput,
};

use super::plan_rules::build_plan_parts;

const PLAN_VERSION: u32 = 1;

pub fn generate_commit_plan(input: GenerateCommitPlanInput) -> CommitPlan {
    let risk_level = input.risk_level;
    let (proposals, excluded_files) = build_plan_parts(input);
    let review_checks = review_checks(&proposals, &excluded_files, risk_level);
    let id = plan_id(&proposals, &excluded_files);
    CommitPlan {
        id,
        version: PLAN_VERSION,
        proposals,
        excluded_files,
        review_checks,
    }
}

fn review_checks(
    proposals: &[CommitPlanProposal],
    excluded: &[CommitPlanExcludedFile],
    risk_level: CommitPlanRiskLevel,
) -> Vec<CommitPlanReviewCheck> {
    vec![
        check(
            "base-plan",
            !proposals.is_empty(),
            "The deterministic base plan contains reviewable proposals.",
            "No files are currently eligible for a proposal.",
        ),
        check(
            "excluded-files",
            excluded.is_empty(),
            "No files are excluded by deterministic safety rules.",
            "Excluded files require explicit review before inclusion.",
        ),
        check(
            "risk-isolation",
            risk_level != CommitPlanRiskLevel::High,
            "The current scope is not classified as high risk.",
            "High-risk scope lowers proposal confidence and requires extra verification.",
        ),
    ]
}

fn check(
    id: &str,
    passed: bool,
    passed_reason: &str,
    warning_reason: &str,
) -> CommitPlanReviewCheck {
    CommitPlanReviewCheck {
        id: id.to_string(),
        status: if passed {
            CommitPlanCheckStatus::Passed
        } else {
            CommitPlanCheckStatus::Warning
        },
        reason: if passed {
            passed_reason
        } else {
            warning_reason
        }
        .to_string(),
    }
}

fn plan_id(proposals: &[CommitPlanProposal], excluded: &[CommitPlanExcludedFile]) -> String {
    let mut hash = 0xcbf29ce484222325_u64;
    for value in proposals
        .iter()
        .flat_map(|proposal| {
            proposal
                .files
                .iter()
                .chain(std::iter::once(&proposal.message))
        })
        .chain(excluded.iter().map(|file| &file.path))
    {
        for byte in value.as_bytes() {
            hash ^= u64::from(*byte);
            hash = hash.wrapping_mul(0x100000001b3);
        }
    }
    format!("commit-plan:v{PLAN_VERSION}:{hash:016x}")
}
