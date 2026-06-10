use std::path::{Path, PathBuf};

use crate::error::AppError;

pub fn ensure_candidate_inside_repo(repo: &Path, candidate: &str) -> Result<PathBuf, AppError> {
    if candidate.trim().is_empty() || Path::new(candidate).is_absolute() {
        return Err(AppError::validation(
            "Cleanup candidate path is invalid",
            "candidate path must be a non-empty repository-relative path",
        ));
    }

    let repo_root = repo
        .canonicalize()
        .map_err(|error| AppError::repository_access("Repository path is unavailable", error.to_string()))?;
    let full_path = repo_root.join(candidate);
    let normalized = normalize_path(&full_path);

    if !normalized.starts_with(&repo_root) {
        return Err(AppError::validation(
            "Cleanup candidate is outside the repository",
            "candidate path escaped the selected repository boundary",
        ));
    }

    Ok(normalized)
}

fn normalize_path(path: &Path) -> PathBuf {
    let mut normalized = PathBuf::new();

    for component in path.components() {
        match component {
            std::path::Component::ParentDir => {
                normalized.pop();
            }
            std::path::Component::CurDir => {}
            other => normalized.push(other.as_os_str()),
        }
    }

    normalized
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_candidate_that_escapes_repo() {
        let repo = std::env::current_dir().expect("current dir should exist");
        let result = ensure_candidate_inside_repo(&repo, "..\\outside.tmp");

        assert!(result.is_err());
    }

    #[test]
    fn accepts_relative_candidate_inside_repo() {
        let repo = std::env::current_dir().expect("current dir should exist");
        let result = ensure_candidate_inside_repo(&repo, "src/main.tsx");

        assert!(result.is_ok());
    }
}
