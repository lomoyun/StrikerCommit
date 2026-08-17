use super::plan::generate_commit_plan;
use crate::models::{
    CommitPlanConfidence, CommitPlanFileDecision, CommitPlanFileGroup, CommitPlanFileInput,
    CommitPlanFileRole, CommitPlanRiskLevel, CommitPlanTurnInput, FileChangeStatus,
    GenerateCommitPlanInput,
};

#[test]
fn groups_files_by_turn_and_role_deterministically() {
    let input = sample_input(vec![
        file("src/services/task.ts", CommitPlanFileRole::CoreChange),
        file("tests/task.test.ts", CommitPlanFileRole::Test),
    ]);

    let first = generate_commit_plan(input.clone());
    let second = generate_commit_plan(input);

    assert_eq!(first, second);
    assert_eq!(2, first.proposals.len());
    assert_eq!(vec!["src/services/task.ts"], first.proposals[0].files);
    assert_eq!(vec!["turn-1"], first.proposals[0].source_turn_ids);
    assert!(first.id.starts_with("commit-plan:v1:"));
}

#[test]
fn excludes_untracked_and_review_blocked_files() {
    let mut untracked = file("tmp/result.json", CommitPlanFileRole::Unknown);
    untracked.status = FileChangeStatus::Untracked;
    let mut blocked = file("src/secret.ts", CommitPlanFileRole::CoreChange);
    blocked.decision = CommitPlanFileDecision::ExcludeFromCommit;

    let plan = generate_commit_plan(sample_input(vec![untracked, blocked]));

    assert!(plan.proposals.is_empty());
    assert_eq!(
        vec!["tmp/result.json", "src/secret.ts"],
        plan.excluded_files
            .iter()
            .map(|file| file.path.as_str())
            .collect::<Vec<_>>()
    );
}

#[test]
fn high_risk_scope_lowers_confidence_without_ai() {
    let mut input = sample_input(vec![file(
        "src/services/task.ts",
        CommitPlanFileRole::CoreChange,
    )]);
    input.risk_level = CommitPlanRiskLevel::High;

    let plan = generate_commit_plan(input);

    assert_eq!(CommitPlanConfidence::Low, plan.proposals[0].confidence);
    assert_eq!("risk-isolation", plan.review_checks[2].id);
}

#[test]
fn preserves_special_paths_as_raw_command_arguments() {
    let path = "src/a file \"quoted\"\\name.ts";
    let plan = generate_commit_plan(sample_input(vec![file(
        path,
        CommitPlanFileRole::CoreChange,
    )]));

    assert_eq!(vec![path], plan.proposals[0].files);
}

#[test]
fn serializes_the_tauri_contract_with_camel_case_fields() {
    let plan = generate_commit_plan(sample_input(vec![file(
        "src/services/task.ts",
        CommitPlanFileRole::CoreChange,
    )]));

    let value = serde_json::to_value(plan).expect("plan should serialize");

    assert_eq!("feat", value["proposals"][0]["type"]);
    assert_eq!("captured", value["proposals"][0]["evidenceLevel"]);
    assert!(value["excludedFiles"].is_array());
    assert!(value["reviewChecks"].is_array());
}

#[test]
fn rejects_empty_file_paths_at_the_tauri_boundary() {
    let input = sample_input(vec![file(" ", CommitPlanFileRole::CoreChange)]);

    let error = crate::commands::commit::generate_commit_plan(input)
        .expect_err("empty paths must fail validation");

    assert_eq!("Validation", error.code);
    assert!(error.recoverable);
}

fn sample_input(files: Vec<CommitPlanFileInput>) -> GenerateCommitPlanInput {
    GenerateCommitPlanInput {
        turns: vec![CommitPlanTurnInput {
            id: "turn-1".to_string(),
            changed_files: files.iter().map(|file| file.path.clone()).collect(),
        }],
        files,
        risk_level: CommitPlanRiskLevel::Low,
    }
}

fn file(path: &str, role: CommitPlanFileRole) -> CommitPlanFileInput {
    CommitPlanFileInput {
        path: path.to_string(),
        status: FileChangeStatus::Modified,
        group: CommitPlanFileGroup::Task,
        role,
        decision: CommitPlanFileDecision::Keep,
    }
}
