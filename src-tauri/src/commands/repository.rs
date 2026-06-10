use crate::error::AppError;
use crate::models::{FileDiff, RepositoryStatus};
use crate::repository;

#[tauri::command]
pub fn get_repository_status(path: String) -> Result<RepositoryStatus, AppError> {
    repository::status::get_repository_status(path)
}

#[tauri::command]
pub fn get_file_diff(path: String, file_path: String) -> Result<FileDiff, AppError> {
    repository::diff::get_file_diff(path, file_path)
}
