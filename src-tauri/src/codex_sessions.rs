use std::fs::{self, File};
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde_json::Value;

use crate::error::AppError;
use crate::models::CodexSessionSummary;

const MAX_SESSION_FILES: usize = 300;
const MAX_LINES_PER_FILE: usize = 5000;

#[derive(Default)]
struct SessionDraft {
    id: Option<String>,
    cwd: Option<String>,
    workspace_roots: Vec<String>,
    started_at: Option<String>,
    originator: Option<String>,
    model_provider: Option<String>,
    cli_version: Option<String>,
    turn_count: u32,
}

pub fn list_for_repository(repository_path: &str) -> Result<Vec<CodexSessionSummary>, AppError> {
    validate_repository_path(repository_path)?;
    let sessions_dir = codex_sessions_dir()?;
    let target = normalize_path(repository_path);
    let mut summaries = collect_session_files(&sessions_dir)?
        .into_iter()
        .filter_map(|path| read_summary(&path, &target).transpose())
        .collect::<Result<Vec<_>, _>>()?;

    summaries.sort_by(|left, right| right.updated_at.cmp(&left.updated_at));
    Ok(summaries)
}

pub fn latest_for_repository(repository_path: &str) -> Result<CodexSessionSummary, AppError> {
    list_for_repository(repository_path)?
        .into_iter()
        .next()
        .ok_or_else(|| {
            AppError::validation(
                "No Codex session was found for this repository",
                "No matching .codex/sessions jsonl file uses the selected repository path",
            )
        })
}

fn read_summary(path: &Path, target: &str) -> Result<Option<CodexSessionSummary>, AppError> {
    let file = File::open(path).map_err(to_scan_error)?;
    let mut draft = SessionDraft::default();

    for line in BufReader::new(file).lines().take(MAX_LINES_PER_FILE) {
        let value = parse_json_line(&line.map_err(to_scan_error)?)?;
        read_event(&mut draft, &value);
    }

    if !matches_repository(&draft, target) {
        return Ok(None);
    }

    Ok(Some(build_summary(path, draft)?))
}

fn read_event(draft: &mut SessionDraft, value: &Value) {
    let payload = value.get("payload").unwrap_or(value);
    match value.get("type").and_then(Value::as_str) {
        Some("session_meta") => read_session_meta(draft, payload),
        Some("turn_context") => read_turn_context(draft, payload),
        Some("response_item") | Some("event_msg") => draft.turn_count += 1,
        _ => {}
    }
}

fn read_session_meta(draft: &mut SessionDraft, payload: &Value) {
    draft.id = string_field(payload, "id").or(draft.id.take());
    draft.cwd = string_field(payload, "cwd").or(draft.cwd.take());
    draft.started_at = string_field(payload, "timestamp").or(draft.started_at.take());
    draft.originator = string_field(payload, "originator").or(draft.originator.take());
    draft.model_provider = string_field(payload, "model_provider").or(draft.model_provider.take());
    draft.cli_version = string_field(payload, "cli_version").or(draft.cli_version.take());
}

fn read_turn_context(draft: &mut SessionDraft, payload: &Value) {
    if draft.cwd.is_none() {
        draft.cwd = string_field(payload, "cwd");
    }
    if let Some(roots) = payload.get("workspace_roots").and_then(Value::as_array) {
        draft.workspace_roots.extend(
            roots
                .iter()
                .filter_map(Value::as_str)
                .map(ToString::to_string),
        );
    }
}

fn build_summary(path: &Path, draft: SessionDraft) -> Result<CodexSessionSummary, AppError> {
    let id = draft.id.or_else(|| id_from_filename(path)).ok_or_else(|| {
        AppError::validation(
            "Codex session id is unavailable",
            path.display().to_string(),
        )
    })?;
    let updated_at = file_modified_epoch(path)?;

    Ok(CodexSessionSummary {
        title: format!("Codex {}", short_id(&id)),
        repository_path: draft.cwd.unwrap_or_default(),
        started_at: epoch_or_default(draft.started_at, &updated_at),
        updated_at,
        originator: draft.originator,
        model_provider: draft.model_provider,
        cli_version: draft.cli_version,
        turn_count: draft.turn_count,
        id,
    })
}

fn matches_repository(draft: &SessionDraft, target: &str) -> bool {
    let cwd_matches = draft.cwd.as_ref().is_some_and(|cwd| {
        let normalized = normalize_path(cwd);
        normalized == target || normalized.starts_with(&format!("{target}/"))
    });
    cwd_matches
        || draft
            .workspace_roots
            .iter()
            .any(|root| normalize_path(root) == target)
}

fn collect_session_files(root: &Path) -> Result<Vec<PathBuf>, AppError> {
    let mut files = Vec::new();
    visit_session_files(root, &mut files)?;
    files.sort_by_key(|path| std::cmp::Reverse(modified_seconds(path)));
    files.truncate(MAX_SESSION_FILES);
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

fn validate_repository_path(repository_path: &str) -> Result<(), AppError> {
    if repository_path.trim().is_empty() {
        return Err(AppError::validation(
            "Repository path is required",
            "list_codex_sessions received an empty repository path",
        ));
    }

    Ok(())
}

fn normalize_path(path: &str) -> String {
    path.replace('\\', "/").trim_end_matches('/').to_lowercase()
}

fn parse_json_line(line: &str) -> Result<Value, AppError> {
    serde_json::from_str(line).map_err(|error| {
        AppError::validation("Codex session file is not valid JSONL", error.to_string())
    })
}

fn string_field(value: &Value, key: &str) -> Option<String> {
    value
        .get(key)
        .and_then(Value::as_str)
        .map(ToString::to_string)
}

fn id_from_filename(path: &Path) -> Option<String> {
    path.file_stem()?
        .to_string_lossy()
        .rsplit('-')
        .next()
        .map(ToString::to_string)
}

fn short_id(id: &str) -> &str {
    id.get(..8).unwrap_or(id)
}

fn file_modified_epoch(path: &Path) -> Result<String, AppError> {
    Ok(modified_seconds(path).to_string())
}

fn epoch_or_default(value: Option<String>, fallback: &str) -> String {
    value
        .filter(|candidate| {
            candidate
                .chars()
                .all(|character| character.is_ascii_digit())
        })
        .unwrap_or_else(|| fallback.to_string())
}

fn modified_seconds(path: &Path) -> u64 {
    fs::metadata(path)
        .and_then(|metadata| metadata.modified())
        .ok()
        .and_then(|time| time.duration_since(UNIX_EPOCH).ok())
        .map(|duration| duration.as_secs())
        .unwrap_or_default()
}

fn to_scan_error(error: impl std::error::Error) -> AppError {
    AppError::repository_access("Codex session scan failed", error.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalized_repository_path_matches_child_cwd() {
        let draft = SessionDraft {
            cwd: Some("E:\\projects\\StrikerCommit\\src".to_string()),
            ..SessionDraft::default()
        };

        assert!(matches_repository(&draft, "e:/projects/strikercommit"));
    }

    #[test]
    fn normalized_repository_path_matches_workspace_root() {
        let draft = SessionDraft {
            workspace_roots: vec!["E:\\projects\\StrikerCommit".to_string()],
            ..SessionDraft::default()
        };

        assert!(matches_repository(&draft, "e:/projects/strikercommit"));
    }
}
