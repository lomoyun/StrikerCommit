use std::path::Path;

use crate::error::AppError;
use crate::models::{
    BranchCycleBaseSource, BranchCycleCommit, BranchCycleInput, GitBranchCycle, GitCommitNode,
};

use super::git_cli::{resolve_repo, run_git};
use super::git_visualization::get_git_branch_log;

const MAX_CYCLE_COMMITS: usize = 80;

pub fn get_git_branch_cycle(input: BranchCycleInput) -> Result<GitBranchCycle, AppError> {
    validate_input(&input)?;
    let repo = resolve_repo(&input.repository_path)?;
    let head_commit = resolve_commit(&repo, &input.branch_name)?;
    let upstream_branch = resolve_upstream(&repo, &input.branch_name);
    let mut warnings = Vec::new();
    let (base_commit, base_source) = resolve_base(
        &repo,
        &input,
        upstream_branch.as_deref(),
        &head_commit,
        &mut warnings,
    );
    let commits = collect_cycle_commits(
        &repo,
        &input.repository_path,
        &input.branch_name,
        &base_commit,
        &mut warnings,
    )?;

    Ok(GitBranchCycle {
        branch_name: input.branch_name,
        upstream_branch,
        base_commit,
        base_source,
        head_commit,
        is_dirty: is_dirty(&repo),
        commits,
        warnings,
    })
}

fn validate_input(input: &BranchCycleInput) -> Result<(), AppError> {
    if input.repository_path.trim().is_empty() {
        return Err(AppError::validation(
            "Repository path is required",
            "empty repository path",
        ));
    }
    if input.branch_name.trim().is_empty() {
        return Err(AppError::validation(
            "Branch name is required",
            "empty branch name",
        ));
    }
    Ok(())
}

fn resolve_base(
    repo: &Path,
    input: &BranchCycleInput,
    upstream: Option<&str>,
    head: &str,
    warnings: &mut Vec<String>,
) -> (String, BranchCycleBaseSource) {
    if let Some(base) = verified_optional_commit(repo, input.assigned_base_commit.as_deref()) {
        return (base, BranchCycleBaseSource::Assigned);
    }
    warn_invalid_candidate(input.assigned_base_commit.as_deref(), "Assigned", warnings);
    if let Some(upstream) = upstream {
        if let Ok(base) = run_git(repo, &["merge-base", &input.branch_name, upstream]) {
            return (base, BranchCycleBaseSource::MergeBase);
        }
        warnings.push("Unable to resolve the upstream merge-base.".to_string());
    }
    resolve_captured_base(repo, input, head, warnings)
}

fn resolve_captured_base(
    repo: &Path,
    input: &BranchCycleInput,
    head: &str,
    warnings: &mut Vec<String>,
) -> (String, BranchCycleBaseSource) {
    if let Some(base) = verified_optional_commit(repo, input.captured_base_commit.as_deref()) {
        return (base, BranchCycleBaseSource::Captured);
    }
    warn_invalid_candidate(input.captured_base_commit.as_deref(), "Captured", warnings);
    warnings.push("Cycle scope is incomplete because no reliable base was found.".to_string());
    (head.to_string(), BranchCycleBaseSource::CurrentHead)
}

fn verified_optional_commit(repo: &Path, candidate: Option<&str>) -> Option<String> {
    let value = candidate?.trim();
    if value.is_empty() {
        return None;
    }
    resolve_commit(repo, value).ok()
}

fn warn_invalid_candidate(candidate: Option<&str>, label: &str, warnings: &mut Vec<String>) {
    if candidate.is_some_and(|value| !value.trim().is_empty()) {
        warnings.push(format!("{label} cycle base is not a valid commit."));
    }
}

fn resolve_commit(repo: &Path, value: &str) -> Result<String, AppError> {
    let revision = format!("{value}^{{commit}}");
    run_git(repo, &["rev-parse", "--verify", &revision])
}

fn resolve_upstream(repo: &Path, branch: &str) -> Option<String> {
    let revision = format!("{branch}@{{upstream}}");
    run_git(
        repo,
        &[
            "rev-parse",
            "--abbrev-ref",
            "--symbolic-full-name",
            &revision,
        ],
    )
    .ok()
    .filter(|value| !value.trim().is_empty())
}

fn collect_cycle_commits(
    repo: &Path,
    repository_path: &str,
    branch: &str,
    base: &str,
    warnings: &mut Vec<String>,
) -> Result<Vec<BranchCycleCommit>, AppError> {
    let branch_log = get_git_branch_log(repository_path.to_string(), branch.to_string())?;
    let mut commits = Vec::new();
    let mut found_base = false;
    for commit in branch_log.commits.into_iter().take(MAX_CYCLE_COMMITS) {
        if commit.hash == base {
            found_base = true;
            break;
        }
        commits.push(with_changed_files(repo, commit));
    }
    if !commits.is_empty() && !found_base {
        warnings.push("Cycle commit history was truncated before the resolved base.".to_string());
    }
    Ok(commits)
}

fn with_changed_files(repo: &Path, commit: GitCommitNode) -> BranchCycleCommit {
    let changed_files = run_git(
        repo,
        &[
            "diff-tree",
            "--no-commit-id",
            "--name-only",
            "-r",
            &commit.hash,
        ],
    )
    .map(|output| output.lines().map(ToString::to_string).collect())
    .unwrap_or_default();
    BranchCycleCommit {
        commit,
        changed_files,
    }
}

fn is_dirty(repo: &Path) -> bool {
    run_git(repo, &["status", "--porcelain"])
        .map(|output| !output.trim().is_empty())
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::process::Command;
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::*;

    struct TestRepo {
        path: std::path::PathBuf,
    }

    impl TestRepo {
        fn new() -> Self {
            let unique = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .unwrap()
                .as_nanos();
            let path = std::env::temp_dir().join(format!("striker-branch-cycle-{unique}"));
            fs::create_dir_all(&path).unwrap();
            git(&path, &["init", "-b", "main"]);
            git(&path, &["config", "user.email", "test@example.com"]);
            git(&path, &["config", "user.name", "Test User"]);
            Self { path }
        }

        fn commit(&self, contents: &str, message: &str) -> String {
            fs::write(self.path.join("tracked.txt"), contents).unwrap();
            git(&self.path, &["add", "tracked.txt"]);
            git(&self.path, &["commit", "-m", message]);
            git_output(&self.path, &["rev-parse", "HEAD"])
        }

        fn input(&self, assigned: Option<String>, captured: Option<String>) -> BranchCycleInput {
            BranchCycleInput {
                repository_path: self.path.to_string_lossy().to_string(),
                branch_name: "main".to_string(),
                assigned_base_commit: assigned,
                captured_base_commit: captured,
            }
        }
    }

    impl Drop for TestRepo {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.path);
        }
    }

    #[test]
    fn resolves_assigned_merge_base_and_captured_precedence() {
        let repo = TestRepo::new();
        let base = repo.commit("base", "base");
        git(&repo.path, &["branch", "baseline", &base]);
        git(
            &repo.path,
            &["branch", "--set-upstream-to", "baseline", "main"],
        );
        let head = repo.commit("head", "head");

        let assigned =
            get_git_branch_cycle(repo.input(Some(head.clone()), Some(base.clone()))).unwrap();
        assert_eq!(BranchCycleBaseSource::Assigned, assigned.base_source);
        assert_eq!(head, assigned.base_commit);

        let merged = get_git_branch_cycle(repo.input(None, Some(head.clone()))).unwrap();
        assert_eq!(BranchCycleBaseSource::MergeBase, merged.base_source);
        assert_eq!(base, merged.base_commit);
        assert_eq!(1, merged.commits.len());
        assert_eq!(
            vec!["tracked.txt".to_string()],
            merged.commits[0].changed_files
        );

        git(&repo.path, &["branch", "--unset-upstream"]);
        let captured = get_git_branch_cycle(repo.input(None, Some(base.clone()))).unwrap();
        assert_eq!(BranchCycleBaseSource::Captured, captured.base_source);
        assert_eq!(base, captured.base_commit);
    }

    fn git(path: &Path, args: &[&str]) {
        let status = Command::new("git")
            .args(args)
            .current_dir(path)
            .status()
            .unwrap();
        assert!(status.success(), "git command failed: {args:?}");
    }

    fn git_output(path: &Path, args: &[&str]) -> String {
        let output = Command::new("git")
            .args(args)
            .current_dir(path)
            .output()
            .unwrap();
        assert!(output.status.success(), "git command failed: {args:?}");
        String::from_utf8(output.stdout).unwrap().trim().to_string()
    }
}
