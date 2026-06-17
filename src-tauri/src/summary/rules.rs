use std::collections::BTreeMap;

use crate::models::{FileChangeStatus, RepositoryStatus, SummaryMode, SummaryResult};

pub fn build_rule_summary(status: &RepositoryStatus, warnings: Vec<String>) -> SummaryResult {
    SummaryResult {
        mode: SummaryMode::Rules,
        main_changes: main_changes(status),
        possible_impact: possible_impact(status),
        suggested_verification: suggested_verification(status),
        warnings,
    }
}

fn main_changes(status: &RepositoryStatus) -> Vec<String> {
    if status.changes.is_empty() {
        return vec!["No working tree changes detected".to_string()];
    }

    let mut counts = BTreeMap::new();
    for change in &status.changes {
        *counts.entry(status_label(&change.status)).or_insert(0) += 1;
    }

    let summary = counts
        .iter()
        .map(|(label, count)| format!("{count} {label}"))
        .collect::<Vec<_>>()
        .join(", ");

    vec![
        format!("{} changed files: {summary}", status.changes.len()),
        format!(
            "{} additions and {} deletions",
            total_additions(status),
            total_deletions(status)
        ),
    ]
}

fn possible_impact(status: &RepositoryStatus) -> Vec<String> {
    let mut impact = Vec::new();

    if status
        .changes
        .iter()
        .any(|change| matches!(change.status, FileChangeStatus::Deleted))
    {
        impact.push("Deleted files may affect imports, routes, or generated assets".to_string());
    }

    if status
        .changes
        .iter()
        .any(|change| is_config_path(&change.path))
    {
        impact.push(
            "Configuration changes may affect build, runtime, or dependency behavior".to_string(),
        );
    }

    if status
        .changes
        .iter()
        .any(|change| change.path.starts_with("src"))
    {
        impact.push("Source changes may affect application behavior".to_string());
    }

    if impact.is_empty() {
        impact.push("Impact appears limited to the listed changed files".to_string());
    }

    impact
}

fn suggested_verification(status: &RepositoryStatus) -> Vec<String> {
    let mut checks = vec!["Review the diff for intended scope".to_string()];

    if status
        .changes
        .iter()
        .any(|change| change.path.ends_with(".rs"))
    {
        checks.push("Run cargo test --manifest-path src-tauri\\Cargo.toml".to_string());
    }

    if status
        .changes
        .iter()
        .any(|change| is_frontend_path(&change.path))
    {
        checks.push("Run npm run lint and npm run build".to_string());
    }

    if checks.len() == 1 {
        checks.push("Run the smallest relevant project validation".to_string());
    }

    checks
}

fn is_config_path(path: &str) -> bool {
    path.ends_with("package.json")
        || path.ends_with("Cargo.toml")
        || path.ends_with("Cargo.lock")
        || path.ends_with("vite.config.ts")
        || path.ends_with("tailwind.config.ts")
}

fn is_frontend_path(path: &str) -> bool {
    path.starts_with("src/") || path.ends_with(".tsx") || path.ends_with(".ts")
}

fn status_label(status: &FileChangeStatus) -> &'static str {
    match status {
        FileChangeStatus::Modified => "modified",
        FileChangeStatus::Added => "added",
        FileChangeStatus::Deleted => "deleted",
        FileChangeStatus::Untracked => "untracked",
        FileChangeStatus::Renamed => "renamed",
    }
}

fn total_additions(status: &RepositoryStatus) -> u32 {
    status.changes.iter().map(|change| change.additions).sum()
}

fn total_deletions(status: &RepositoryStatus) -> u32 {
    status.changes.iter().map(|change| change.deletions).sum()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::FileChange;

    #[test]
    fn builds_rule_summary_from_change_stats() {
        let status = RepositoryStatus {
            path: "repo".to_string(),
            branch: "main".to_string(),
            head: "abc123".to_string(),
            is_dirty: true,
            scan_started_at: "1".to_string(),
            scan_duration_ms: 2,
            changes: vec![FileChange {
                path: "src/app/App.tsx".to_string(),
                status: FileChangeStatus::Modified,
                is_binary: false,
                additions: 10,
                deletions: 2,
            }],
            warnings: vec![],
        };

        let result = build_rule_summary(&status, vec![]);

        assert_eq!(SummaryMode::Rules, result.mode);
        assert!(result.main_changes[0].contains("1 changed files"));
        assert!(result
            .suggested_verification
            .iter()
            .any(|item| item.contains("npm run")));
    }
}
