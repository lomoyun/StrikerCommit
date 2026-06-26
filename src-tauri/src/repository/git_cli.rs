use std::path::Path;
use std::process::Command;

use crate::error::AppError;

pub fn run_git(repo: &Path, args: &[&str]) -> Result<String, AppError> {
    let output = Command::new("git")
        .args(["-c", "core.quotepath=false"])
        .args(args)
        .current_dir(repo)
        .output()
        .map_err(|err| AppError::repository_access("Unable to run git", err.to_string()))?;

    if !output.status.success() {
        let details = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(AppError::repository_access("Git command failed", details));
    }

    Ok(String::from_utf8_lossy(&output.stdout)
        .trim_end()
        .to_string())
}

pub fn resolve_repo(path: &str) -> Result<std::path::PathBuf, AppError> {
    let candidate = Path::new(path);

    if !candidate.exists() {
        return Err(AppError::invalid_repository(
            "Repository path does not exist",
            path.to_string(),
        ));
    }

    let root = run_git(candidate, &["rev-parse", "--show-toplevel"])?;
    Ok(std::path::PathBuf::from(root))
}
