use std::collections::HashMap;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use crate::error::AppError;
use crate::models::{FileChange, FileChangeStatus, RepositoryStatus};

use super::git_cli::{resolve_repo, run_git};

pub fn get_repository_status(path: String) -> Result<RepositoryStatus, AppError> {
    let started = Instant::now();
    let scan_started_at = current_timestamp();
    let repo = resolve_repo(&path)?;
    let branch =
        run_git(&repo, &["branch", "--show-current"]).unwrap_or_else(|_| "HEAD".to_string());
    let head = run_git(&repo, &["rev-parse", "--short", "HEAD"]).unwrap_or_default();
    let status_output = run_git(&repo, &["status", "--porcelain=v1"])?;
    let stats = collect_stats(&repo);
    let mut changes = parse_status(&status_output, &stats);

    changes.sort_by(|left, right| left.path.cmp(&right.path));

    Ok(RepositoryStatus {
        path: repo.to_string_lossy().to_string(),
        branch,
        head,
        is_dirty: !changes.is_empty(),
        scan_started_at,
        scan_duration_ms: started.elapsed().as_millis(),
        changes,
        warnings: Vec::new(),
    })
}

fn collect_stats(repo: &std::path::Path) -> HashMap<String, (u32, u32, bool)> {
    let mut stats = HashMap::new();

    if let Ok(output) = run_git(repo, &["diff", "--numstat"]) {
        for line in output.lines() {
            let parts: Vec<&str> = line.split('\t').collect();
            if parts.len() >= 3 {
                let is_binary = parts[0] == "-" || parts[1] == "-";
                let additions = parts[0].parse().unwrap_or(0);
                let deletions = parts[1].parse().unwrap_or(0);
                stats.insert(parts[2].to_string(), (additions, deletions, is_binary));
            }
        }
    }

    stats
}

fn parse_status(output: &str, stats: &HashMap<String, (u32, u32, bool)>) -> Vec<FileChange> {
    output
        .lines()
        .filter_map(|line| parse_status_line(line, stats))
        .collect()
}

fn parse_status_line(line: &str, stats: &HashMap<String, (u32, u32, bool)>) -> Option<FileChange> {
    if line.len() < 4 {
        return None;
    }

    let code = &line[..2];
    let raw_path = line[3..].trim();
    let path = raw_path
        .split(" -> ")
        .last()
        .unwrap_or(raw_path)
        .to_string();
    let status = status_from_code(code);
    let (additions, deletions, is_binary) = stats.get(&path).copied().unwrap_or((0, 0, false));

    Some(FileChange {
        path,
        status,
        is_binary,
        additions,
        deletions,
    })
}

fn status_from_code(code: &str) -> FileChangeStatus {
    if code == "??" {
        return FileChangeStatus::Untracked;
    }

    if code.contains('R') {
        FileChangeStatus::Renamed
    } else if code.contains('A') {
        FileChangeStatus::Added
    } else if code.contains('D') {
        FileChangeStatus::Deleted
    } else {
        FileChangeStatus::Modified
    }
}

fn current_timestamp() -> String {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or_default();

    format!("{seconds}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_status_and_numstat() {
        let mut stats = HashMap::new();
        stats.insert("src/main.tsx".to_string(), (12, 3, false));

        let change = parse_status_line(" M src/main.tsx", &stats).expect("status line");

        assert_eq!(change.path, "src/main.tsx");
        assert_eq!(change.additions, 12);
        assert_eq!(change.deletions, 3);
        assert!(matches!(change.status, FileChangeStatus::Modified));
    }

    #[test]
    fn parses_untracked_without_stats() {
        let stats = HashMap::new();
        let change = parse_status_line("?? notes.tmp", &stats).expect("status line");

        assert_eq!(change.path, "notes.tmp");
        assert_eq!(change.additions, 0);
        assert!(matches!(change.status, FileChangeStatus::Untracked));
    }
}
