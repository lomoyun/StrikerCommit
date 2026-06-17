use std::path::PathBuf;

use tauri::Manager;

use crate::codex_sessions;
use crate::codex_turns;
use crate::error::AppError;
use crate::models::{CodexSessionSummary, ManualReviewSessionResult};
use crate::repository::status::get_repository_status;
use crate::storage::session_store;

#[tauri::command]
pub fn list_codex_sessions(repository_path: String) -> Result<Vec<CodexSessionSummary>, AppError> {
    codex_sessions::list_for_repository(&repository_path)
}

#[tauri::command]
pub fn import_latest_codex_session(
    app: tauri::AppHandle,
    repository_path: String,
) -> Result<ManualReviewSessionResult, AppError> {
    let git_status = get_repository_status(repository_path)?;
    let codex_import =
        codex_turns::latest_import_for_repository(&git_status.path, &git_status.changes)?;
    session_store::start_codex_review_session(
        &database_path(&app)?,
        codex_import.summary,
        codex_import.turns,
        git_status,
    )
}

fn database_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    app.path()
        .app_data_dir()
        .map(|path| path.join("adw.sqlite"))
        .map_err(|error| {
            AppError::storage("Local session storage is unavailable", error.to_string())
        })
}
