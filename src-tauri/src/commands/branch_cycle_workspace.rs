use std::path::PathBuf;

use tauri::Manager;

use crate::error::AppError;
use crate::models::{
    BranchCycleWorkspaceRecord, LoadBranchCycleWorkspaceInput, SaveBranchCycleWorkspaceInput,
};
use crate::storage::branch_cycle_workspace_store;

#[tauri::command]
pub fn load_branch_cycle_workspace(
    app: tauri::AppHandle,
    input: LoadBranchCycleWorkspaceInput,
) -> Result<BranchCycleWorkspaceRecord, AppError> {
    branch_cycle_workspace_store::load(&database_path(&app)?, input)
}

#[tauri::command]
pub fn save_branch_cycle_workspace(
    app: tauri::AppHandle,
    input: SaveBranchCycleWorkspaceInput,
) -> Result<BranchCycleWorkspaceRecord, AppError> {
    branch_cycle_workspace_store::save(&database_path(&app)?, input)
}

fn database_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    app.path()
        .app_data_dir()
        .map(|path| path.join("adw.sqlite"))
        .map_err(|error| {
            AppError::storage(
                "Local Branch Cycle workspace storage is unavailable",
                error.to_string(),
            )
        })
}
