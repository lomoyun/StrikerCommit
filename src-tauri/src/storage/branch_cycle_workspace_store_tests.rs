use std::collections::BTreeMap;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::models::{
    BranchCycleAttributionAssignment, BranchCycleCommitPlanAdjustments,
    BranchCycleReadinessAcknowledgement, BranchCycleWorkspaceState, LoadBranchCycleWorkspaceInput,
    SaveBranchCycleWorkspaceInput,
};
use crate::storage::branch_cycle_workspace_store::{load, save};

fn database(name: &str) -> std::path::PathBuf {
    let id = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap()
        .as_nanos();
    std::env::temp_dir().join(format!("striker-cycle-{name}-{id}.sqlite"))
}

fn scope(head: &str, base: &str) -> LoadBranchCycleWorkspaceInput {
    LoadBranchCycleWorkspaceInput {
        repository_path: "E:\\Repo\\".into(),
        branch_name: "main".into(),
        cycle_base_commit: base.into(),
        head_commit: head.into(),
    }
}

fn state() -> BranchCycleWorkspaceState {
    BranchCycleWorkspaceState {
        version: 1,
        attribution_assignments: vec![BranchCycleAttributionAssignment {
            id: "assignment-1".into(),
            file_path: "src/app.ts".into(),
            session_id: "session-1".into(),
            turn_id: None,
            reason: "User confirmed".into(),
            previous_evidence_level: "scanned".into(),
            created_at: "1".into(),
        }],
        readiness_acknowledgements: vec![BranchCycleReadinessAcknowledgement {
            id: "ack-1".into(),
            finding_id: "risk-1".into(),
            reason: "Reviewed".into(),
            previous_evidence_level: "captured".into(),
            created_at: "1".into(),
        }],
        commit_plan_adjustments: BranchCycleCommitPlanAdjustments {
            manually_excluded_paths: vec!["tmp/debug.log".into()],
            manually_included_paths: vec![],
            message_overrides: BTreeMap::new(),
        },
    }
}

#[test]
fn state_round_trip_normalizes_path_and_detects_stale_head() {
    let database = database("round-trip");
    let saved = save(
        &database,
        SaveBranchCycleWorkspaceInput {
            repository_path: "E:\\Repo\\".into(),
            branch_name: "main".into(),
            cycle_base_commit: "base-1".into(),
            head_commit: "head-1".into(),
            state: state(),
        },
    )
    .expect("save should work");
    assert!(saved.persisted);
    assert_eq!("e:/repo", saved.repository_path);
    assert_eq!(state(), saved.state);
    let stale = load(&database, scope("head-2", "base-1")).expect("load should work");
    assert!(stale.stale);
    assert_eq!(state(), stale.state);
}

#[test]
fn changed_base_returns_latest_state_as_stale() {
    let database = database("base-stale");
    save(
        &database,
        SaveBranchCycleWorkspaceInput {
            repository_path: "E:/Repo".into(),
            branch_name: "main".into(),
            cycle_base_commit: "base-1".into(),
            head_commit: "head-1".into(),
            state: state(),
        },
    )
    .expect("save should work");
    let stale = load(&database, scope("head-1", "base-2")).expect("load should work");
    assert!(stale.stale);
    assert_eq!("base-1", stale.cycle_base_commit);
}

#[test]
fn invalid_acknowledgement_is_rejected() {
    let database = database("validation");
    let mut invalid = state();
    invalid.readiness_acknowledgements[0].reason = " ".into();
    let error = save(
        &database,
        SaveBranchCycleWorkspaceInput {
            repository_path: "E:/Repo".into(),
            branch_name: "main".into(),
            cycle_base_commit: "base".into(),
            head_commit: "head".into(),
            state: invalid,
        },
    )
    .expect_err("empty reason should fail");
    assert_eq!("Validation", error.code);
}
