use std::path::PathBuf;

use tauri::Manager;

use crate::error::AppError;
use crate::models::{
    CreateManualReviewSessionInput, ManualReviewSessionResult, RefreshReviewSessionInput,
    ReviewSessionSummary,
};
use crate::repository::status::get_repository_status;
use crate::storage::session_store;

#[tauri::command]
pub fn start_manual_review_session(
    app: tauri::AppHandle,
    input: CreateManualReviewSessionInput,
) -> Result<ManualReviewSessionResult, AppError> {
    let git_status = get_repository_status(input.repository_path.clone())?;
    session_store::start_manual_review_session(&database_path(&app)?, input, git_status)
}

#[tauri::command]
pub fn refresh_review_session(
    app: tauri::AppHandle,
    input: RefreshReviewSessionInput,
) -> Result<ManualReviewSessionResult, AppError> {
    let detail = session_store::get_review_session(&database_path(&app)?, input.review_session_id.clone())?;
    let git_status = get_repository_status(detail.detail.repository_path)?;

    session_store::refresh_review_session(&database_path(&app)?, input.review_session_id, git_status)
}

#[tauri::command]
pub fn list_review_sessions(
    app: tauri::AppHandle,
    repository_path: Option<String>,
) -> Result<Vec<ReviewSessionSummary>, AppError> {
    session_store::list_review_sessions(&database_path(&app)?, repository_path)
}

#[tauri::command]
pub fn get_review_session(
    app: tauri::AppHandle,
    review_session_id: String,
) -> Result<ManualReviewSessionResult, AppError> {
    session_store::get_review_session(&database_path(&app)?, review_session_id)
}

fn database_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    app.path()
        .app_data_dir()
        .map(|path| path.join("adw.sqlite"))
        .map_err(|error| AppError::storage("Local session storage is unavailable", error.to_string()))
}
