use crate::models::{
    CleanupAction, CleanupCategory, CleanupSuggestion, FileChange, FileChangeStatus,
};

pub fn suggestion_for_change(change: &FileChange) -> CleanupSuggestion {
    let category = category_for_path(&change.path);
    let action = action_for_change(change, &category);
    let requires_confirmation = matches!(action, CleanupAction::Delete);

    CleanupSuggestion {
        path: change.path.clone(),
        category,
        action,
        reason: reason_for_change(change),
        requires_confirmation,
    }
}

fn action_for_change(change: &FileChange, category: &CleanupCategory) -> CleanupAction {
    match (&change.status, category) {
        (FileChangeStatus::Untracked, CleanupCategory::Temp)
        | (FileChangeStatus::Untracked, CleanupCategory::Cache)
        | (FileChangeStatus::Untracked, CleanupCategory::Log)
        | (FileChangeStatus::Untracked, CleanupCategory::BuildArtifact) => CleanupAction::Delete,
        (FileChangeStatus::Untracked, CleanupCategory::Debug) => CleanupAction::Ignore,
        (FileChangeStatus::Untracked, _) => CleanupAction::Review,
        (FileChangeStatus::Deleted, _) => CleanupAction::Commit,
        (FileChangeStatus::Modified, _)
        | (FileChangeStatus::Added, _)
        | (FileChangeStatus::Renamed, _) => CleanupAction::Commit,
    }
}

fn category_for_path(path: &str) -> CleanupCategory {
    let normalized = path.replace('\\', "/").to_lowercase();

    if normalized.ends_with(".log") || normalized.contains("/logs/") {
        CleanupCategory::Log
    } else if normalized.ends_with(".tmp")
        || normalized.ends_with(".temp")
        || normalized.contains("/tmp/")
    {
        CleanupCategory::Temp
    } else if normalized.contains("__pycache__") || normalized.contains("/.cache/") {
        CleanupCategory::Cache
    } else if is_build_artifact(&normalized) {
        CleanupCategory::BuildArtifact
    } else if normalized.contains("debug") {
        CleanupCategory::Debug
    } else if normalized.starts_with("src/") || normalized.starts_with(".trellis/") {
        CleanupCategory::Other
    } else {
        CleanupCategory::Untracked
    }
}

fn is_build_artifact(path: &str) -> bool {
    path.starts_with("dist/")
        || path.starts_with("build/")
        || path.starts_with("target/")
        || path.starts_with("coverage/")
        || path.contains("/dist/")
        || path.contains("/target/")
}

fn reason_for_change(change: &FileChange) -> String {
    match change.status {
        FileChangeStatus::Untracked => {
            "Untracked file should be reviewed before commit or cleanup".to_string()
        }
        FileChangeStatus::Modified => {
            "Modified tracked file likely belongs in the next commit".to_string()
        }
        FileChangeStatus::Added => "New tracked file likely belongs in the next commit".to_string(),
        FileChangeStatus::Deleted => {
            "Deleted tracked file should be committed or restored".to_string()
        }
        FileChangeStatus::Renamed => {
            "Renamed tracked file likely belongs in the next commit".to_string()
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn untracked_temp_file_requires_delete_confirmation() {
        let suggestion = suggestion_for_change(&sample_change(
            "tmp/output.tmp",
            FileChangeStatus::Untracked,
        ));

        assert_eq!(CleanupCategory::Temp, suggestion.category);
        assert_eq!(CleanupAction::Delete, suggestion.action);
        assert!(suggestion.requires_confirmation);
    }

    #[test]
    fn modified_source_file_is_commit_candidate() {
        let suggestion = suggestion_for_change(&sample_change(
            "src/app/App.tsx",
            FileChangeStatus::Modified,
        ));

        assert_eq!(CleanupAction::Commit, suggestion.action);
        assert!(!suggestion.requires_confirmation);
    }

    fn sample_change(path: &str, status: FileChangeStatus) -> FileChange {
        FileChange {
            path: path.to_string(),
            status,
            is_binary: false,
            additions: 1,
            deletions: 0,
        }
    }
}
