use std::path::PathBuf;
use serde_json::{json, Value};
use tauri::Manager;
use crate::error::AppError;
use super::{links, models::{LinkInput, Operation, Request, TaskLink}, runtime};

#[tauri::command]
pub async fn tll_request(app: tauri::AppHandle, request: Request) -> Result<Value, AppError> {
    let directory = runtime::runtime_directory(&app.path().resource_dir().map_err(path_error)?)?;
    runtime::call(&directory, request).await
}

#[tauri::command]
pub fn list_tll_links(app: tauri::AppHandle, repository_path: String, task_id: String) -> Result<Vec<TaskLink>, AppError> {
    let root = runtime::repository(&repository_path)?;
    links::list(&database(&app)?, &root.to_string_lossy(), &task_id)
}

#[tauri::command]
pub async fn save_tll_link(app: tauri::AppHandle, mut input: LinkInput) -> Result<Vec<TaskLink>, AppError> {
    let root = runtime::repository(&input.repository_path)?;
    input.repository_path = root.to_string_lossy().to_string();
    let current = tll_request(app.clone(), Request { repository_path: input.repository_path.clone(),
        operation: Operation::Show, input: json!({"id": input.task_id}), read_only: true }).await?;
    if current["revision"].as_str() != Some(&input.task_revision) {
        return Err(AppError::validation("Task changed; refresh before assigning evidence", "stale task revision"));
    }
    links::save(&database(&app)?, input)
}

#[tauri::command]
pub fn remove_tll_link(app: tauri::AppHandle, repository_path: String, id: String) -> Result<(), AppError> {
    let root = runtime::repository(&repository_path)?;
    links::remove(&database(&app)?, &root.to_string_lossy(), &id)
}

fn database(app: &tauri::AppHandle) -> Result<PathBuf, AppError> { Ok(app.path().app_data_dir().map_err(path_error)?.join("adw.sqlite")) }
fn path_error(error: impl std::error::Error) -> AppError { AppError::storage("Local application storage is unavailable", error.to_string()) }
