use crate::error::AppError;
use crate::models::{DiffHunk, FileDiff, FileDiffKind};

use super::git_cli::{resolve_repo, run_git};

const MAX_TEXT_DIFF_BYTES: usize = 200_000;

pub fn get_file_diff(path: String, file_path: String) -> Result<FileDiff, AppError> {
    let repo = resolve_repo(&path)?;
    let diff = run_git(&repo, &["diff", "--no-ext-diff", "--", &file_path])?;

    if diff.is_empty() {
        return Ok(FileDiff {
            path: file_path,
            kind: FileDiffKind::Unavailable,
            hunks: Vec::new(),
            warning: Some("No text diff is available for this file".to_string()),
        });
    }

    if diff.contains("Binary files") {
        return Ok(FileDiff {
            path: file_path,
            kind: FileDiffKind::Binary,
            hunks: Vec::new(),
            warning: Some("Binary diff is not shown in MVP".to_string()),
        });
    }

    if diff.len() > MAX_TEXT_DIFF_BYTES {
        return Ok(FileDiff {
            path: file_path,
            kind: FileDiffKind::TooLarge,
            hunks: Vec::new(),
            warning: Some("Diff is too large to display in MVP".to_string()),
        });
    }

    Ok(FileDiff {
        path: file_path,
        kind: FileDiffKind::Text,
        hunks: vec![DiffHunk {
            header: "working tree".to_string(),
            lines: diff.lines().map(str::to_string).collect(),
        }],
        warning: None,
    })
}
