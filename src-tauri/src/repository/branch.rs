use crate::error::AppError;
use crate::models::GitVisualization;

use super::git_cli::{resolve_repo, run_git};
use super::git_visualization;

pub fn switch_git_branch(path: String, branch_name: String) -> Result<GitVisualization, AppError> {
    let repo = resolve_repo(&path)?;
    let target = branch_name.trim();

    if target.is_empty() {
        return Err(AppError::validation(
            "Branch name is required",
            "empty branch_name",
        ));
    }

    if target.contains('\n') || target.contains('\r') {
        return Err(AppError::validation(
            "Branch name is invalid",
            "branch_name contains a line break",
        ));
    }

    let status_output = run_git(&repo, &["status", "--porcelain=v1"])?;
    if !status_output.trim().is_empty() {
        return Err(AppError::validation(
            "Working tree has uncommitted changes; commit, stash, or discard them before switching branches.",
            status_output,
        ));
    }

    let current = run_git(&repo, &["branch", "--show-current"]).unwrap_or_default();
    if current == target {
        return git_visualization::get_git_visualization(repo.to_string_lossy().to_string());
    }

    if let Some(remote_target) = remote_switch_target(target) {
        run_git(&repo, &["switch", "--track", remote_target.as_str()])?;
    } else {
        run_git(&repo, &["switch", "--", target])?;
    }

    git_visualization::get_git_visualization(repo.to_string_lossy().to_string())
}

fn remote_switch_target(branch_name: &str) -> Option<String> {
    branch_name
        .strip_prefix("remotes/")
        .map(ToString::to_string)
        .or_else(|| {
            branch_name
                .strip_prefix("origin/")
                .map(|_| branch_name.to_string())
        })
}

#[cfg(test)]
mod tests {
    use super::remote_switch_target;

    #[test]
    fn normalizes_full_remote_ref_for_switch_track() {
        assert_eq!(
            Some("origin/feature".to_string()),
            remote_switch_target("remotes/origin/feature"),
        );
    }

    #[test]
    fn keeps_short_remote_ref_for_switch_track() {
        assert_eq!(
            Some("origin/feature".to_string()),
            remote_switch_target("origin/feature"),
        );
    }

    #[test]
    fn leaves_local_branch_for_regular_switch() {
        assert_eq!(None, remote_switch_target("feature"));
    }
}
