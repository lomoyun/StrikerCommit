use std::path::PathBuf;

use tauri::Manager;

use crate::error::AppError;
use crate::models::{CreateTaskInput, CreateTaskSnapshotInput, Task, TaskSnapshot};
use crate::storage::task_store;

#[tauri::command]
pub fn create_task(app: tauri::AppHandle, input: CreateTaskInput) -> Result<Task, AppError> {
    task_store::create_task(&database_path(&app)?, input)
}

#[tauri::command]
pub fn list_tasks(app: tauri::AppHandle) -> Result<Vec<Task>, AppError> {
    task_store::list_tasks(&database_path(&app)?)
}

#[tauri::command]
pub fn archive_task(app: tauri::AppHandle, task_id: String) -> Result<Task, AppError> {
    task_store::archive_task(&database_path(&app)?, task_id)
}

#[tauri::command]
pub fn create_task_snapshot(
    app: tauri::AppHandle,
    input: CreateTaskSnapshotInput,
) -> Result<TaskSnapshot, AppError> {
    task_store::create_snapshot(&database_path(&app)?, input)
}

#[tauri::command]
pub fn list_task_snapshots(
    app: tauri::AppHandle,
    task_id: String,
) -> Result<Vec<TaskSnapshot>, AppError> {
    task_store::list_snapshots(&database_path(&app)?, task_id)
}

fn database_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    app.path()
        .app_data_dir()
        .map(|path| path.join("adw.sqlite"))
        .map_err(|error| AppError::storage("Local task storage is unavailable", error.to_string()))
}
