use super::plan_copy::{bucket_label, bucket_name, proposal_summary, proposal_type_name};
use crate::models::{
    CommitPlanConfidence, CommitPlanEvidenceLevel, CommitPlanExcludedFile, CommitPlanFileDecision,
    CommitPlanFileGroup, CommitPlanFileInput, CommitPlanFileRole, CommitPlanProposal,
    CommitPlanProposalType, CommitPlanRiskLevel, CommitPlanTurnInput, FileChangeStatus,
    GenerateCommitPlanInput,
};

#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum PlanBucket {
    Core,
    Tests,
    Config,
    Docs,
    Data,
    Generated,
    Debug,
    Temp,
    Other,
}

struct PlanGroup {
    bucket: PlanBucket,
    files: Vec<CommitPlanFileInput>,
    source_turn_ids: Vec<String>,
}

pub(super) fn build_plan_parts(
    input: GenerateCommitPlanInput,
) -> (Vec<CommitPlanProposal>, Vec<CommitPlanExcludedFile>) {
    let risk_level = input.risk_level;
    let (groups, excluded) = group_files(input.files, &input.turns);
    let proposals = groups
        .iter()
        .map(|group| proposal_for(group, risk_level))
        .filter(|proposal| !proposal.files.is_empty())
        .collect();
    (proposals, excluded)
}

fn group_files(
    files: Vec<CommitPlanFileInput>,
    turns: &[CommitPlanTurnInput],
) -> (Vec<PlanGroup>, Vec<CommitPlanExcludedFile>) {
    let mut groups: Vec<PlanGroup> = Vec::new();
    let mut excluded = Vec::new();
    for file in files {
        let source_turn_ids = source_turn_ids(turns, &file.path);
        if let Some(reason) = exclusion_reason(&file) {
            excluded.push(CommitPlanExcludedFile {
                evidence_level: evidence_level(&source_turn_ids),
                path: file.path,
                reason: reason.to_string(),
                source_turn_ids,
            });
        } else {
            push_group(&mut groups, file, source_turn_ids);
        }
    }
    (groups, excluded)
}

fn push_group(
    groups: &mut Vec<PlanGroup>,
    file: CommitPlanFileInput,
    source_turn_ids: Vec<String>,
) {
    let bucket = bucket_for(&file);
    let primary_turn = primary_turn_id(&source_turn_ids);
    if let Some(group) = groups.iter_mut().find(|group| {
        group.bucket == bucket && primary_turn_id(&group.source_turn_ids) == primary_turn
    }) {
        group.files.push(file);
        merge_ids(&mut group.source_turn_ids, source_turn_ids);
    } else {
        groups.push(PlanGroup {
            bucket,
            files: vec![file],
            source_turn_ids,
        });
    }
}

fn proposal_for(group: &PlanGroup, risk_level: CommitPlanRiskLevel) -> CommitPlanProposal {
    let proposal_type = proposal_type(group);
    let type_name = proposal_type_name(proposal_type);
    let summary = proposal_summary(group.bucket);
    let message = proposal_scope(&group.files)
        .map(|scope| format!("{type_name}({scope}): {summary}"))
        .unwrap_or_else(|| format!("{type_name}: {summary}"));
    CommitPlanProposal {
        confidence: confidence_for(group, risk_level),
        evidence_level: evidence_level(&group.source_turn_ids),
        files: group.files.iter().map(|file| file.path.clone()).collect(),
        id: format!(
            "proposal:{}:{}",
            primary_turn_id(&group.source_turn_ids),
            bucket_name(group.bucket)
        ),
        message,
        reason: proposal_reason(group),
        source_turn_ids: group.source_turn_ids.clone(),
        proposal_type,
    }
}

fn exclusion_reason(file: &CommitPlanFileInput) -> Option<&'static str> {
    match file.decision {
        CommitPlanFileDecision::DeleteCandidate => {
            Some("Cleanup candidate requires explicit review.")
        }
        CommitPlanFileDecision::ExcludeFromCommit => {
            Some("Excluded from the Commit Plan by review decision.")
        }
        CommitPlanFileDecision::Ignore => Some("Ignored by review decision."),
        _ if matches!(file.status, FileChangeStatus::Untracked) => {
            Some("Untracked files require explicit inclusion.")
        }
        _ if matches!(
            file.group,
            CommitPlanFileGroup::Debug | CommitPlanFileGroup::Temp
        ) =>
        {
            Some("Debug or temporary files stay excluded by default.")
        }
        _ => None,
    }
}

fn bucket_for(file: &CommitPlanFileInput) -> PlanBucket {
    if file.group == CommitPlanFileGroup::Temp || matches!(file.status, FileChangeStatus::Untracked)
    {
        return PlanBucket::Temp;
    }
    if file.group == CommitPlanFileGroup::Debug || is_debug_path(&file.path) {
        return PlanBucket::Debug;
    }
    match file.role {
        CommitPlanFileRole::Generated => PlanBucket::Generated,
        CommitPlanFileRole::Test => PlanBucket::Tests,
        CommitPlanFileRole::Config => PlanBucket::Config,
        CommitPlanFileRole::Doc => PlanBucket::Docs,
        _ if is_data_path(&file.path) => PlanBucket::Data,
        CommitPlanFileRole::CoreChange => PlanBucket::Core,
        CommitPlanFileRole::Unknown => PlanBucket::Other,
    }
}

fn proposal_type(group: &PlanGroup) -> CommitPlanProposalType {
    match group.bucket {
        PlanBucket::Docs => CommitPlanProposalType::Docs,
        PlanBucket::Tests => CommitPlanProposalType::Test,
        PlanBucket::Config | PlanBucket::Generated | PlanBucket::Data => {
            CommitPlanProposalType::Chore
        }
        _ if group
            .files
            .iter()
            .any(|file| matches!(file.status, FileChangeStatus::Deleted)) =>
        {
            CommitPlanProposalType::Fix
        }
        PlanBucket::Core => CommitPlanProposalType::Feat,
        _ => CommitPlanProposalType::Chore,
    }
}

fn confidence_for(group: &PlanGroup, risk: CommitPlanRiskLevel) -> CommitPlanConfidence {
    if group.source_turn_ids.is_empty() || risk == CommitPlanRiskLevel::High {
        CommitPlanConfidence::Low
    } else if group.source_turn_ids.len() == 1 && group.bucket != PlanBucket::Other {
        CommitPlanConfidence::High
    } else {
        CommitPlanConfidence::Medium
    }
}

fn proposal_scope(files: &[CommitPlanFileInput]) -> Option<String> {
    files.iter().find_map(|file| {
        let normalized = file.path.replace('\\', "/");
        let parts = normalized.split('/').collect::<Vec<_>>();
        if matches!(parts.first().copied(), Some("src" | "src-tauri" | "tests")) {
            parts.get(1).map(|part| trim_extension(part).to_string())
        } else {
            None
        }
    })
}

fn proposal_reason(group: &PlanGroup) -> String {
    let source = if group.source_turn_ids.is_empty() {
        "current file scan".to_string()
    } else {
        format!(
            "source Turn{}",
            if group.source_turn_ids.len() > 1 {
                "s"
            } else {
                ""
            }
        )
    };
    format!("Grouped by {source} and {}.", bucket_label(group.bucket))
}

fn source_turn_ids(turns: &[CommitPlanTurnInput], path: &str) -> Vec<String> {
    turns
        .iter()
        .filter(|turn| turn.changed_files.iter().any(|changed| changed == path))
        .map(|turn| turn.id.clone())
        .collect()
}

fn merge_ids(target: &mut Vec<String>, source: Vec<String>) {
    for id in source {
        if !target.contains(&id) {
            target.push(id);
        }
    }
}

fn primary_turn_id(ids: &[String]) -> &str {
    ids.last().map(String::as_str).unwrap_or("scan")
}

fn evidence_level(ids: &[String]) -> CommitPlanEvidenceLevel {
    if ids.is_empty() {
        CommitPlanEvidenceLevel::Scanned
    } else {
        CommitPlanEvidenceLevel::Captured
    }
}

fn is_debug_path(path: &str) -> bool {
    let normalized = path.to_ascii_lowercase();
    normalized.contains("debug") || normalized.ends_with(".log")
}

fn is_data_path(path: &str) -> bool {
    matches!(
        path.rsplit('.')
            .next()
            .map(str::to_ascii_lowercase)
            .as_deref(),
        Some("csv" | "db" | "jsonl" | "sqlite" | "sql" | "xml")
    )
}

fn trim_extension(value: &str) -> &str {
    value
        .rsplit_once('.')
        .map(|(stem, _)| stem)
        .unwrap_or(value)
}
