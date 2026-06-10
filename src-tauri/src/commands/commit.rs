use crate::commit;
use crate::error::AppError;
use crate::models::{CommitSuggestion, GenerateCommitSuggestionInput};

#[tauri::command]
pub fn generate_commit_suggestion(
    input: GenerateCommitSuggestionInput,
) -> Result<CommitSuggestion, AppError> {
    commit::service::generate_commit_suggestion(input)
}
