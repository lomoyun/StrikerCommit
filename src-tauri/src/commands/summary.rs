use crate::error::AppError;
use crate::models::{GenerateSummaryInput, SummaryResult};
use crate::summary;

#[tauri::command]
pub fn generate_summary(input: GenerateSummaryInput) -> Result<SummaryResult, AppError> {
    summary::service::generate_summary(input)
}
