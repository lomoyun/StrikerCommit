use crate::cleanup;
use crate::error::AppError;
use crate::models::{AnalyzeCleanupInput, CleanupSuggestion};

#[tauri::command]
pub fn analyze_cleanup(input: AnalyzeCleanupInput) -> Result<Vec<CleanupSuggestion>, AppError> {
    cleanup::service::analyze_cleanup(input)
}
