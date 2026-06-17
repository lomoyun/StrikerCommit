use std::path::PathBuf;

use tauri::Manager;

use crate::error::AppError;
use crate::models::{
    CreateManualReviewSessionInput, ManualReviewSessionResult, RefreshReviewSessionInput,
    ReviewSessionSummary, SessionTurn,
};
use crate::repository::status::get_repository_status;
use crate::storage::{session_store, session_summary_store, session_turn_store};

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
    let detail =
        session_store::get_review_session(&database_path(&app)?, input.review_session_id.clone())?;
    let git_status = get_repository_status(detail.detail.repository_path)?;

    session_store::refresh_review_session(
        &database_path(&app)?,
        input.review_session_id,
        git_status,
    )
}

#[tauri::command]
pub fn list_review_sessions(
    app: tauri::AppHandle,
    repository_path: Option<String>,
) -> Result<Vec<ReviewSessionSummary>, AppError> {
    session_summary_store::list_review_sessions(&database_path(&app)?, repository_path)
}

#[tauri::command]
pub fn get_review_session(
    app: tauri::AppHandle,
    review_session_id: String,
) -> Result<ManualReviewSessionResult, AppError> {
    session_store::get_review_session(&database_path(&app)?, review_session_id)
}

#[tauri::command]
pub fn list_review_session_turns(
    app: tauri::AppHandle,
    review_session_id: String,
) -> Result<Vec<SessionTurn>, AppError> {
    session_turn_store::list_review_session_turns(&database_path(&app)?, review_session_id)
}

#[tauri::command]
pub fn get_review_session_turn(
    app: tauri::AppHandle,
    review_session_id: String,
    turn_id: String,
) -> Result<SessionTurn, AppError> {
    session_turn_store::get_review_session_turn(&database_path(&app)?, review_session_id, turn_id)
}

fn database_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    app.path()
        .app_data_dir()
        .map(|path| path.join("adw.sqlite"))
        .map_err(|error| {
            AppError::storage("Local session storage is unavailable", error.to_string())
        })
}
