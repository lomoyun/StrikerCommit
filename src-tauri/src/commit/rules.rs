use crate::models::{CommitSuggestion, FileChangeStatus, RepositoryStatus};

pub fn build_rule_commit_suggestion(
    status: &RepositoryStatus,
    warnings: Vec<String>,
) -> CommitSuggestion {
    let commit_type = infer_commit_type(status);
    let scope = infer_scope(status);
    let message = format!("{commit_type}({scope}): update workspace changes");

    CommitSuggestion {
        commit_type,
        message,
        body: build_body(status),
        split_suggestions: split_suggestions(status),
        confidence: confidence_for_status(status),
        warnings,
    }
}

fn infer_commit_type(status: &RepositoryStatus) -> String {
    if status
        .changes
        .iter()
        .all(|change| is_doc_path(&change.path))
    {
        "docs".to_string()
    } else if status
        .changes
        .iter()
        .any(|change| is_test_path(&change.path))
    {
        "test".to_string()
    } else if status
        .changes
        .iter()
        .any(|change| is_config_path(&change.path))
    {
        "chore".to_string()
    } else if status
        .changes
        .iter()
        .any(|change| matches!(change.status, FileChangeStatus::Added))
    {
        "feat".to_string()
    } else {
        "fix".to_string()
    }
}

fn infer_scope(status: &RepositoryStatus) -> String {
    if status
        .changes
        .iter()
        .any(|change| change.path.starts_with("src-tauri/"))
    {
        "backend".to_string()
    } else if status
        .changes
        .iter()
        .any(|change| change.path.starts_with("src/"))
    {
        "frontend".to_string()
    } else {
        "repo".to_string()
    }
}

fn build_body(status: &RepositoryStatus) -> Option<String> {
    if status.changes.is_empty() {
        return Some("No working tree changes detected.".to_string());
    }

    Some(format!(
        "{} files changed on branch {}.",
        status.changes.len(),
        status.branch
    ))
}

fn split_suggestions(status: &RepositoryStatus) -> Vec<String> {
    let mut suggestions = Vec::new();

    if status
        .changes
        .iter()
        .any(|change| change.path.starts_with("src-tauri/"))
        && status
            .changes
            .iter()
            .any(|change| change.path.starts_with("src/"))
    {
        suggestions.push(
            "Consider splitting backend and frontend changes if they are independently valuable"
                .to_string(),
        );
    }

    if status
        .changes
        .iter()
        .any(|change| matches!(change.status, FileChangeStatus::Untracked))
    {
        suggestions.push("Review untracked files before staging".to_string());
    }

    if suggestions.is_empty() {
        suggestions.push("Single commit appears reasonable for the current change set".to_string());
    }

    suggestions
}

fn confidence_for_status(status: &RepositoryStatus) -> f32 {
    if status.changes.is_empty() {
        0.4
    } else if status.changes.len() <= 10 {
        0.8
    } else {
        0.6
    }
}

fn is_doc_path(path: &str) -> bool {
    path.starts_with("docs/") || path.ends_with(".md") || path.ends_with(".docx")
}

fn is_test_path(path: &str) -> bool {
    path.contains("test") || path.ends_with(".spec.ts") || path.ends_with("_tests.rs")
}

fn is_config_path(path: &str) -> bool {
    path.ends_with("package.json") || path.ends_with("Cargo.toml") || path.ends_with("Cargo.lock")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::FileChange;

    #[test]
    fn suggests_docs_type_for_docs_only_changes() {
        let result = build_rule_commit_suggestion(&sample_status("docs/readme.md"), vec![]);

        assert_eq!("docs", result.commit_type);
        assert!(result.message.starts_with("docs("));
    }

    #[test]
    fn suggests_split_when_backend_and_frontend_change() {
        let mut status = sample_status("src-tauri/src/lib.rs");
        status.changes.push(sample_change("src/app/App.tsx"));

        let result = build_rule_commit_suggestion(&status, vec![]);

        assert!(result.split_suggestions[0].contains("backend and frontend"));
    }

    fn sample_status(path: &str) -> RepositoryStatus {
        RepositoryStatus {
            path: "repo".to_string(),
            branch: "main".to_string(),
            head: "abc123".to_string(),
            is_dirty: true,
            scan_started_at: "1".to_string(),
            scan_duration_ms: 2,
            changes: vec![sample_change(path)],
            warnings: vec![],
        }
    }

    fn sample_change(path: &str) -> FileChange {
        FileChange {
            path: path.to_string(),
            status: FileChangeStatus::Modified,
            is_binary: false,
            additions: 1,
            deletions: 0,
        }
    }
}
