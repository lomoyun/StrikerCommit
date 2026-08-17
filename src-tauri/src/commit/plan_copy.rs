use crate::models::CommitPlanProposalType;

use super::plan_rules::PlanBucket;

pub(super) fn proposal_type_name(value: CommitPlanProposalType) -> &'static str {
    match value {
        CommitPlanProposalType::Feat => "feat",
        CommitPlanProposalType::Fix => "fix",
        CommitPlanProposalType::Test => "test",
        CommitPlanProposalType::Docs => "docs",
        CommitPlanProposalType::Chore => "chore",
    }
}

pub(super) fn proposal_summary(bucket: PlanBucket) -> &'static str {
    match bucket {
        PlanBucket::Tests => "cover changed behavior",
        PlanBucket::Docs => "update documentation",
        PlanBucket::Config => "update configuration",
        PlanBucket::Generated => "refresh generated artifacts",
        PlanBucket::Data => "update data files",
        PlanBucket::Core => "update implementation",
        _ => "review related changes",
    }
}

pub(super) fn bucket_name(bucket: PlanBucket) -> &'static str {
    match bucket {
        PlanBucket::Core => "core",
        PlanBucket::Tests => "tests",
        PlanBucket::Config => "config",
        PlanBucket::Docs => "docs",
        PlanBucket::Data => "data",
        PlanBucket::Generated => "generated",
        PlanBucket::Debug => "debug",
        PlanBucket::Temp => "temp",
        PlanBucket::Other => "other",
    }
}

pub(super) fn bucket_label(bucket: PlanBucket) -> &'static str {
    match bucket {
        PlanBucket::Core => "Core changes",
        PlanBucket::Tests => "Tests",
        PlanBucket::Config => "Configuration",
        PlanBucket::Docs => "Documentation",
        PlanBucket::Data => "Data",
        PlanBucket::Generated => "Generated files",
        PlanBucket::Debug => "Debug files",
        PlanBucket::Temp => "Temporary files",
        PlanBucket::Other => "Other changes",
    }
}
