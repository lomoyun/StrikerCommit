use crate::models::{FileChangeStatus, RepositoryStatus};

pub fn review_status_for(status: &RepositoryStatus) -> &'static str {
    if status.is_dirty {
        "reviewing"
    } else {
        "ready_to_commit"
    }
}

pub fn status_to_str(status: &FileChangeStatus) -> &'static str {
    match status {
        FileChangeStatus::Added => "added",
        FileChangeStatus::Deleted => "deleted",
        FileChangeStatus::Modified => "modified",
        FileChangeStatus::Renamed => "renamed",
        FileChangeStatus::Untracked => "untracked",
    }
}

pub fn group_for(path: &str) -> &'static str {
    let lower = path.to_lowercase();
    if lower.contains("tmp/") || lower.contains("temp") || lower.contains("target/") {
        "temp"
    } else if lower.contains("debug") || lower.ends_with(".log") {
        "debug"
    } else if lower.contains("schema") || lower.ends_with(".toml") || lower.ends_with(".json") {
        "related"
    } else {
        "task"
    }
}

pub fn role_for(path: &str) -> &'static str {
    if path.starts_with("tests/") || path.contains(".test.") {
        "test"
    } else if path.ends_with(".toml") || path.ends_with(".json") {
        "config"
    } else if path.ends_with(".md") || path.starts_with("docs/") {
        "doc"
    } else {
        "core_change"
    }
}
