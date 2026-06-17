use std::collections::HashMap;

use crate::error::AppError;
use crate::models::{
    FileChangeStatus, GitBranchLog, GitBranchRef, GitCommitNode, GitLane, GitLaneKind,
    GitVisualFile, GitVisualization,
};

use super::git_cli::{resolve_repo, run_git};

const MAX_COMMITS: &str = "80";
const LOG_SEPARATOR: &str = "\x1f";

#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct BranchStatus {
    branch: String,
    upstream: Option<String>,
    ahead: u32,
    behind: u32,
}

#[derive(Debug, Clone)]
struct StatusEntry {
    path: String,
    index_state: char,
    worktree_state: char,
    status: FileChangeStatus,
}

pub fn get_git_visualization(path: String) -> Result<GitVisualization, AppError> {
    let repo = resolve_repo(&path)?;
    let status_output = run_git(&repo, &["status", "--porcelain=v1", "-b"])?;
    let branch_status = parse_branch_status(&status_output);
    let staged_stats = collect_numstat(&repo, &["diff", "--cached", "--numstat"]);
    let unstaged_stats = collect_numstat(&repo, &["diff", "--numstat"]);
    let files = parse_files(&status_output, &staged_stats, &unstaged_stats);
    let branches = collect_branches(&repo);

    Ok(GitVisualization {
        repository_path: repo.to_string_lossy().to_string(),
        current_branch: branch_status.branch,
        head_commit: current_head(&repo),
        upstream_branch: branch_status.upstream,
        ahead: branch_status.ahead,
        behind: branch_status.behind,
        is_dirty: !files.is_empty(),
        branches,
        lanes: build_lanes(files),
        recent_commits: Vec::new(),
        warnings: Vec::new(),
    })
}

pub fn get_git_branch_log(path: String, branch_name: String) -> Result<GitBranchLog, AppError> {
    if branch_name.trim().is_empty() {
        return Err(AppError::validation(
            "Branch name is required",
            "empty branch_name",
        ));
    }

    let repo = resolve_repo(&path)?;
    let branches = collect_branches(&repo);
    let commits = collect_branch_commits(&repo, &branch_name, &branches)?;

    Ok(GitBranchLog {
        branch_name,
        commits,
        warnings: Vec::new(),
    })
}

fn current_head(repo: &std::path::Path) -> String {
    run_git(repo, &["rev-parse", "--short", "HEAD"]).unwrap_or_else(|_| "unborn".to_string())
}

fn collect_numstat(repo: &std::path::Path, args: &[&str]) -> HashMap<String, (u32, u32, bool)> {
    let mut stats = HashMap::new();
    let Ok(output) = run_git(repo, args) else {
        return stats;
    };

    for line in output.lines() {
        if let Some((path, additions, deletions, is_binary)) = parse_numstat_line(line) {
            stats.insert(path, (additions, deletions, is_binary));
        }
    }

    stats
}

fn parse_numstat_line(line: &str) -> Option<(String, u32, u32, bool)> {
    let parts: Vec<&str> = line.split('\t').collect();
    if parts.len() < 3 {
        return None;
    }

    let is_binary = parts[0] == "-" || parts[1] == "-";
    Some((
        parts[2].to_string(),
        parts[0].parse().unwrap_or(0),
        parts[1].parse().unwrap_or(0),
        is_binary,
    ))
}

fn parse_branch_status(output: &str) -> BranchStatus {
    let line = output.lines().next().unwrap_or("## HEAD");
    let value = line.trim_start_matches("## ");
    let (left, meta) = value.split_once(" [").unwrap_or((value, ""));
    let (branch, upstream) = parse_branch_and_upstream(left);

    BranchStatus {
        branch,
        upstream,
        ahead: parse_count(meta, "ahead "),
        behind: parse_count(meta, "behind "),
    }
}

fn parse_branch_and_upstream(value: &str) -> (String, Option<String>) {
    if let Some((branch, upstream)) = value.split_once("...") {
        return (branch.to_string(), Some(upstream.to_string()));
    }

    (value.to_string(), None)
}

fn parse_count(meta: &str, label: &str) -> u32 {
    meta.split([',', ']'])
        .find_map(|part| part.trim().strip_prefix(label))
        .and_then(|value| value.parse().ok())
        .unwrap_or(0)
}

fn parse_files(
    output: &str,
    staged_stats: &HashMap<String, (u32, u32, bool)>,
    unstaged_stats: &HashMap<String, (u32, u32, bool)>,
) -> Vec<GitVisualFile> {
    output
        .lines()
        .filter(|line| !line.starts_with("##"))
        .filter_map(|line| parse_status_line(line, staged_stats, unstaged_stats))
        .collect()
}

fn parse_status_line(
    line: &str,
    staged_stats: &HashMap<String, (u32, u32, bool)>,
    unstaged_stats: &HashMap<String, (u32, u32, bool)>,
) -> Option<GitVisualFile> {
    let entry = parse_status_entry(line)?;
    let (additions, deletions, is_binary) =
        combined_stats(&entry.path, staged_stats, unstaged_stats);
    let lane_id = lane_id_for(&entry.path, &entry.status);

    Some(GitVisualFile {
        path: entry.path,
        status: entry.status,
        index_state: state_label(entry.index_state),
        worktree_state: state_label(entry.worktree_state),
        additions,
        deletions,
        is_binary,
        lane_id,
    })
}

fn parse_status_entry(line: &str) -> Option<StatusEntry> {
    if line.len() < 4 {
        return None;
    }

    let chars: Vec<char> = line.chars().collect();
    let raw_path = line[3..].trim();
    let path = raw_path
        .split(" -> ")
        .last()
        .unwrap_or(raw_path)
        .to_string();
    let index_state = chars[0];
    let worktree_state = chars[1];

    Some(StatusEntry {
        path,
        index_state,
        worktree_state,
        status: status_from_states(index_state, worktree_state),
    })
}

fn combined_stats(
    path: &str,
    staged_stats: &HashMap<String, (u32, u32, bool)>,
    unstaged_stats: &HashMap<String, (u32, u32, bool)>,
) -> (u32, u32, bool) {
    let staged = staged_stats.get(path).copied().unwrap_or_default();
    let unstaged = unstaged_stats.get(path).copied().unwrap_or_default();
    (
        staged.0 + unstaged.0,
        staged.1 + unstaged.1,
        staged.2 || unstaged.2,
    )
}

fn status_from_states(index_state: char, worktree_state: char) -> FileChangeStatus {
    if index_state == '?' && worktree_state == '?' {
        return FileChangeStatus::Untracked;
    }

    if index_state == 'R' || worktree_state == 'R' {
        FileChangeStatus::Renamed
    } else if index_state == 'A' || worktree_state == 'A' {
        FileChangeStatus::Added
    } else if index_state == 'D' || worktree_state == 'D' {
        FileChangeStatus::Deleted
    } else {
        FileChangeStatus::Modified
    }
}

fn state_label(value: char) -> String {
    match value {
        ' ' => "clean",
        '?' => "untracked",
        'M' => "modified",
        'A' => "added",
        'D' => "deleted",
        'R' => "renamed",
        'C' => "copied",
        'U' => "conflict",
        _ => "changed",
    }
    .to_string()
}

fn build_lanes(files: Vec<GitVisualFile>) -> Vec<GitLane> {
    lane_defs()
        .into_iter()
        .map(|(id, title, kind)| build_lane(id, title, kind, &files))
        .filter(|lane| lane.file_count > 0 || lane.kind == GitLaneKind::Task)
        .collect()
}

fn build_lane(id: &str, title: &str, kind: GitLaneKind, files: &[GitVisualFile]) -> GitLane {
    let lane_files: Vec<GitVisualFile> = files
        .iter()
        .filter(|file| file.lane_id == id)
        .cloned()
        .collect();

    GitLane {
        id: id.to_string(),
        title: title.to_string(),
        file_count: lane_files.len() as u32,
        additions: lane_files.iter().map(|file| file.additions).sum(),
        deletions: lane_files.iter().map(|file| file.deletions).sum(),
        files: lane_files,
        kind,
    }
}

fn lane_defs() -> Vec<(&'static str, &'static str, GitLaneKind)> {
    vec![
        ("task", "Task Files", GitLaneKind::Task),
        ("related", "Related Files", GitLaneKind::Related),
        ("debug", "Debug / Logs", GitLaneKind::Debug),
        ("temp", "Temp / Build", GitLaneKind::Temp),
        ("untracked", "Untracked", GitLaneKind::Untracked),
    ]
}

fn lane_id_for(path: &str, status: &FileChangeStatus) -> String {
    let normalized = path.to_lowercase();
    if matches!(status, FileChangeStatus::Untracked) {
        return "untracked".to_string();
    }
    if normalized.contains("debug") || normalized.ends_with(".log") {
        return "debug".to_string();
    }
    if normalized.contains("tmp/") || normalized.contains("temp") || normalized.contains("target/")
    {
        return "temp".to_string();
    }
    if normalized.ends_with(".toml")
        || normalized.ends_with(".json")
        || normalized.contains("schema")
    {
        return "related".to_string();
    }
    "task".to_string()
}

fn collect_branches(repo: &std::path::Path) -> Vec<GitBranchRef> {
    let format = format!(
        "--format=%(refname:short){0}%(objectname:short){0}%(HEAD){0}%(upstream:short)",
        LOG_SEPARATOR
    );
    let Ok(output) = run_git(repo, &["branch", "--all", &format]) else {
        return Vec::new();
    };

    output
        .lines()
        .enumerate()
        .filter_map(parse_branch_line)
        .collect()
}

fn parse_branch_line((index, line): (usize, &str)) -> Option<GitBranchRef> {
    let parts: Vec<&str> = line.split(LOG_SEPARATOR).collect();
    if parts.len() < 4 {
        return None;
    }
    let name = parts[0].trim().to_string();
    if name.contains(" -> ") {
        return None;
    }

    Some(GitBranchRef {
        is_remote: name.starts_with("remotes/") || name.starts_with("origin/"),
        name,
        short_commit: parts[1].to_string(),
        is_current: parts[2] == "*",
        upstream: empty_to_none(parts[3]),
        color_index: (index % 8) as u32,
    })
}

fn collect_branch_commits(
    repo: &std::path::Path,
    branch_name: &str,
    branches: &[GitBranchRef],
) -> Result<Vec<GitCommitNode>, AppError> {
    let format = format!(
        "--pretty=format:%H{0}%h{0}%P{0}%s{0}%an{0}%ct{0}%D",
        LOG_SEPARATOR
    );
    let output = run_git(
        repo,
        &[
            "log",
            branch_name,
            "--topo-order",
            "--decorate=short",
            "--max-count",
            MAX_COMMITS,
            &format,
        ],
    )?;

    Ok(output
        .lines()
        .filter_map(|line| parse_commit_line(line, branches))
        .collect())
}

fn parse_commit_line(line: &str, branches: &[GitBranchRef]) -> Option<GitCommitNode> {
    let parts: Vec<&str> = line.split(LOG_SEPARATOR).collect();
    if parts.len() < 7 {
        return None;
    }
    let refs = parse_refs(parts[6]);
    let branch_refs = refs_to_branches(&refs);
    let color_index = color_for_commit(parts[1], &branch_refs, branches);

    Some(GitCommitNode {
        hash: parts[0].to_string(),
        short_hash: parts[1].to_string(),
        parent_hashes: parts[2]
            .split_whitespace()
            .map(ToString::to_string)
            .collect(),
        subject: parts[3].to_string(),
        author: parts[4].to_string(),
        timestamp: parts[5].to_string(),
        is_head: refs.iter().any(|value| value == "HEAD"),
        branch_refs,
        color_index,
        refs,
    })
}

fn parse_refs(value: &str) -> Vec<String> {
    value
        .split(',')
        .map(str::trim)
        .filter(|part| !part.is_empty())
        .map(ToString::to_string)
        .collect()
}

fn refs_to_branches(refs: &[String]) -> Vec<String> {
    refs.iter()
        .filter(|value| !value.starts_with("tag:") && value.as_str() != "HEAD")
        .cloned()
        .collect()
}

fn color_for_commit(short_hash: &str, branch_refs: &[String], branches: &[GitBranchRef]) -> u32 {
    if let Some(branch) = branches
        .iter()
        .find(|branch| branch_refs.iter().any(|ref_name| ref_name == &branch.name))
    {
        return branch.color_index;
    }
    if let Some(branch) = branches
        .iter()
        .find(|branch| branch.short_commit == short_hash)
    {
        return branch.color_index;
    }
    0
}

fn empty_to_none(value: &str) -> Option<String> {
    if value.trim().is_empty() {
        None
    } else {
        Some(value.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_branch_status_with_ahead_and_behind() {
        let status =
            parse_branch_status("## main...origin/main [ahead 2, behind 1]\n M src/app.tsx");

        assert_eq!("main", status.branch);
        assert_eq!(Some("origin/main".to_string()), status.upstream);
        assert_eq!(2, status.ahead);
        assert_eq!(1, status.behind);
    }

    #[test]
    fn parses_status_file_with_index_and_worktree_state() {
        let mut unstaged = HashMap::new();
        unstaged.insert("src/app.tsx".to_string(), (10, 2, false));

        let file = parse_status_line(" M src/app.tsx", &HashMap::new(), &unstaged).expect("file");

        assert_eq!("src/app.tsx", file.path);
        assert_eq!("clean", file.index_state);
        assert_eq!("modified", file.worktree_state);
        assert_eq!(10, file.additions);
        assert_eq!("task", file.lane_id);
    }

    #[test]
    fn untracked_files_use_untracked_lane() {
        let file =
            parse_status_line("?? notes.tmp", &HashMap::new(), &HashMap::new()).expect("file");

        assert!(matches!(file.status, FileChangeStatus::Untracked));
        assert_eq!("untracked", file.lane_id);
    }

    #[test]
    fn parses_commit_refs() {
        let branches = vec![GitBranchRef {
            name: "main".to_string(),
            short_commit: "abc123".to_string(),
            is_current: true,
            is_remote: false,
            upstream: Some("origin/main".to_string()),
            color_index: 2,
        }];
        let commit = parse_commit_line(
            "abcdef\x1fabc123\x1f001122\x1fsubject\x1fAda\x1f1765321200\x1fHEAD, main",
            &branches,
        )
        .expect("commit");

        assert!(commit.is_head);
        assert_eq!(vec!["HEAD".to_string(), "main".to_string()], commit.refs);
        assert_eq!(vec!["001122".to_string()], commit.parent_hashes);
        assert_eq!(vec!["main".to_string()], commit.branch_refs);
        assert_eq!(2, commit.color_index);
    }

    #[test]
    fn parses_merge_commit_parent_hashes() {
        let commit = parse_commit_line(
            "abcdef\x1fabc123\x1f001122 334455\x1fmerge branch\x1fAda\x1f1765321200\x1ffeature/a",
            &[],
        )
        .expect("commit");

        assert_eq!(
            vec!["001122".to_string(), "334455".to_string()],
            commit.parent_hashes
        );
        assert_eq!(vec!["feature/a".to_string()], commit.branch_refs);
    }

    #[test]
    fn parses_branch_ref_line() {
        let branch = parse_branch_line((3, "main\x1fabc123\x1f*\x1forigin/main")).expect("branch");

        assert_eq!("main", branch.name);
        assert!(branch.is_current);
        assert_eq!(Some("origin/main".to_string()), branch.upstream);
        assert_eq!(3, branch.color_index);
    }
}
