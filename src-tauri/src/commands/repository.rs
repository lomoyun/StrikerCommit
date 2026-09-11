use crate::error::AppError;
use crate::models::{
    BranchCycleInput, FileDiff, GitBranchCycle, GitBranchLog, GitVisualization, RepositoryStatus,
};
use crate::repository;

#[tauri::command]
pub fn get_repository_status(path: String) -> Result<RepositoryStatus, AppError> {
    repository::status::get_repository_status(path)
}

#[tauri::command]
pub fn get_git_visualization(path: String) -> Result<GitVisualization, AppError> {
    repository::git_visualization::get_git_visualization(path)
}

#[tauri::command]
pub fn get_git_branch_log(path: String, branch_name: String) -> Result<GitBranchLog, AppError> {
    repository::git_visualization::get_git_branch_log(path, branch_name)
}

#[tauri::command]
pub fn get_git_branch_cycle(input: BranchCycleInput) -> Result<GitBranchCycle, AppError> {
    repository::branch_cycle::get_git_branch_cycle(input)
}

#[tauri::command]
pub fn switch_git_branch(path: String, branch_name: String) -> Result<GitVisualization, AppError> {
    repository::branch::switch_git_branch(path, branch_name)
}

#[tauri::command]
pub fn get_file_diff(path: String, file_path: String) -> Result<FileDiff, AppError> {
    repository::diff::get_file_diff(path, file_path)
}
