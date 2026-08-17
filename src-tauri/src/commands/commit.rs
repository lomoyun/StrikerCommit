use crate::commit;
use crate::error::AppError;
use crate::models::{
    CommitPlan, CommitSuggestion, GenerateCommitPlanInput, GenerateCommitSuggestionInput,
};

#[tauri::command]
pub fn generate_commit_plan(input: GenerateCommitPlanInput) -> Result<CommitPlan, AppError> {
    if input.files.iter().any(|file| file.path.trim().is_empty()) {
        return Err(AppError::validation(
            "Commit Plan file paths cannot be empty",
            "generate_commit_plan received an empty file path",
        ));
    }
    Ok(commit::plan::generate_commit_plan(input))
}

#[tauri::command]
pub fn generate_commit_suggestion(
    input: GenerateCommitSuggestionInput,
) -> Result<CommitSuggestion, AppError> {
    commit::service::generate_commit_suggestion(input)
}
