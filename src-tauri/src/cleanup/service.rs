use crate::cleanup::rules::suggestion_for_change;
use crate::cleanup::safety::ensure_candidate_inside_repo;
use crate::error::AppError;
use crate::models::{AnalyzeCleanupInput, CleanupSuggestion, FileChangeStatus};
use crate::repository;
use crate::repository::git_cli::resolve_repo;

pub fn analyze_cleanup(input: AnalyzeCleanupInput) -> Result<Vec<CleanupSuggestion>, AppError> {
    if input.repository_path.trim().is_empty() {
        return Err(AppError::validation(
            "Repository path is required",
            "analyze_cleanup received an empty repository path",
        ));
    }

    let repo = resolve_repo(&input.repository_path)?;
    let status = repository::status::get_repository_status(input.repository_path)?;
    let mut suggestions = Vec::new();

    for change in status.changes {
        ensure_candidate_inside_repo(&repo, &change.path)?;
        if should_include_candidate(&change.status) {
            suggestions.push(suggestion_for_change(&change));
        }
    }

    Ok(suggestions)
}

fn should_include_candidate(status: &FileChangeStatus) -> bool {
    matches!(
        status,
        FileChangeStatus::Untracked
            | FileChangeStatus::Modified
            | FileChangeStatus::Added
            | FileChangeStatus::Deleted
            | FileChangeStatus::Renamed
    )
}
