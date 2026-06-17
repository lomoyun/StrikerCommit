use std::fs;
use std::path::{Path, PathBuf};

use crate::error::AppError;

pub fn find_session_file(session_id: &str) -> Result<PathBuf, AppError> {
    collect_session_files(&codex_sessions_dir()?)?
        .into_iter()
        .find(|path| path.to_string_lossy().contains(session_id))
        .ok_or_else(|| AppError::validation("Codex session file was not found", session_id))
}

fn collect_session_files(root: &Path) -> Result<Vec<PathBuf>, AppError> {
    let mut files = Vec::new();
    visit_session_files(root, &mut files)?;
    Ok(files)
}

fn visit_session_files(dir: &Path, files: &mut Vec<PathBuf>) -> Result<(), AppError> {
    if !dir.exists() {
        return Ok(());
    }

    for entry in fs::read_dir(dir).map_err(to_scan_error)? {
        let path = entry.map_err(to_scan_error)?.path();
        if path.is_dir() {
            visit_session_files(&path, files)?;
        } else if path
            .extension()
            .is_some_and(|extension| extension == "jsonl")
        {
            files.push(path);
        }
    }

    Ok(())
}

fn codex_sessions_dir() -> Result<PathBuf, AppError> {
    let home = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME"));
    home.map(|value| PathBuf::from(value).join(".codex").join("sessions"))
        .ok_or_else(|| {
            AppError::validation(
                "User home directory is unavailable",
                "USERPROFILE/HOME is not set",
            )
        })
}

fn to_scan_error(error: impl std::error::Error) -> AppError {
    AppError::repository_access("Codex session scan failed", error.to_string())
}
