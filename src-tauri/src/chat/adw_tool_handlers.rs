#![allow(dead_code)]

use std::path::{Component, Path, PathBuf};

use serde::Deserialize;
use serde_json::{json, Value};

use crate::chat::adw_tools::{
    ToolScope, BUILD_CONTEXT_PACK, CONTEXT_PACK_OUTPUT_CHARS, GET_FILE_DIFF, GET_REPOSITORY_STATUS,
    GET_REVIEW_SESSION, GET_TURN_DETAIL, STANDARD_OUTPUT_CHARS,
};
use crate::chat::tools::{ToolCall, ToolExecutionResult, ToolExecutionStatus};
use crate::error::AppError;
use crate::repository::{diff, status};
use crate::storage::{session_store, session_turn_store};

const MAX_CONTEXT_FILES: usize = 5;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct FileDiffArgs {
    file_path: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct ContextPackArgs {
    #[serde(default)]
    file_paths: Vec<String>,
}

pub(crate) fn repository_status(call: &ToolCall, scope: &ToolScope) -> ToolExecutionResult {
    execute(call, GET_REPOSITORY_STATUS, STANDARD_OUTPUT_CHARS, || {
        let repository = scope.repository_path()?;
        let value = status::get_repository_status(repository.to_string_lossy().to_string())?;
        serde_json::to_value(value).map_err(serialization_error)
    })
}

pub(crate) fn file_diff(call: &ToolCall, scope: &ToolScope) -> ToolExecutionResult {
    execute(call, GET_FILE_DIFF, STANDARD_OUTPUT_CHARS, || {
        let arguments: FileDiffArgs = parse_arguments(call)?;
        let repository = scope.repository_path()?;
        let relative_path = safe_relative_path(repository, &arguments.file_path)?;
        let value = diff::get_file_diff(repository.to_string_lossy().to_string(), relative_path)?;
        serde_json::to_value(value).map_err(serialization_error)
    })
}

pub(crate) fn review_session(call: &ToolCall, scope: &ToolScope) -> ToolExecutionResult {
    execute(call, GET_REVIEW_SESSION, STANDARD_OUTPUT_CHARS, || {
        parse_empty_arguments(call)?;
        review_session_value(scope)
    })
}

pub(crate) fn turn_detail(call: &ToolCall, scope: &ToolScope) -> ToolExecutionResult {
    execute(call, GET_TURN_DETAIL, STANDARD_OUTPUT_CHARS, || {
        parse_empty_arguments(call)?;
        validate_session_repository(scope)?;
        let session_id = scope.review_session_id()?;
        let turn_id = scope.turn_id()?;
        let turn = session_turn_store::get_review_session_turn(
            scope.database_path(),
            session_id.to_string(),
            turn_id.to_string(),
        )?;
        Ok(json!({ "sessionId": session_id, "turn": turn }))
    })
}

pub(crate) fn context_pack(call: &ToolCall, scope: &ToolScope) -> ToolExecutionResult {
    execute(call, BUILD_CONTEXT_PACK, CONTEXT_PACK_OUTPUT_CHARS, || {
        let arguments: ContextPackArgs = parse_arguments(call)?;
        if arguments.file_paths.len() > MAX_CONTEXT_FILES {
            return Err(AppError::validation(
                "Too many files were requested for the context pack",
                format!("maximum file count is {MAX_CONTEXT_FILES}"),
            ));
        }
        let repository = scope.repository_path()?;
        let repository_status =
            status::get_repository_status(repository.to_string_lossy().to_string())?;
        let mut diffs = Vec::new();
        for file_path in arguments.file_paths {
            let relative_path = safe_relative_path(repository, &file_path)?;
            diffs.push(diff::get_file_diff(
                repository.to_string_lossy().to_string(),
                relative_path,
            )?);
        }
        let session = scope
            .review_session_id()
            .ok()
            .map(|_| review_session_value(scope))
            .transpose()?;
        let turn = scoped_turn_value(scope)?;
        Ok(json!({
            "repositoryStatus": repository_status,
            "diffs": diffs,
            "reviewSession": session,
            "turnDetail": turn
        }))
    })
}

fn scoped_turn_value(scope: &ToolScope) -> Result<Option<Value>, AppError> {
    let Ok(turn_id) = scope.turn_id() else {
        return Ok(None);
    };
    validate_session_repository(scope)?;
    let session_id = scope.review_session_id()?;
    let turn = session_turn_store::get_review_session_turn(
        scope.database_path(),
        session_id.to_string(),
        turn_id.to_string(),
    )?;
    Ok(Some(json!({ "sessionId": session_id, "turn": turn })))
}

fn review_session_value(scope: &ToolScope) -> Result<Value, AppError> {
    validate_session_repository(scope)?;
    let result = session_store::get_review_session(
        scope.database_path(),
        scope.review_session_id()?.to_string(),
    )?;
    serde_json::to_value(result).map_err(serialization_error)
}

fn validate_session_repository(scope: &ToolScope) -> Result<(), AppError> {
    let repository = scope.repository_path()?;
    let session_id = scope.review_session_id()?;
    let session_repository =
        session_store::get_review_session_repository_path(scope.database_path(), session_id)?;
    let session_repository = std::fs::canonicalize(&session_repository).map_err(|error| {
        AppError::repository_access(
            "The review session repository is unavailable",
            error.to_string(),
        )
    })?;
    if session_repository != repository {
        return Err(AppError::validation(
            "The review session does not belong to the selected repository",
            "review session repository scope mismatch",
        ));
    }
    Ok(())
}

fn safe_relative_path(repository: &Path, raw_path: &str) -> Result<String, AppError> {
    let relative = Path::new(raw_path);
    if relative.as_os_str().is_empty()
        || relative.is_absolute()
        || relative.components().any(|component| {
            matches!(
                component,
                Component::ParentDir | Component::RootDir | Component::Prefix(_)
            )
        })
    {
        return Err(path_scope_error(raw_path));
    }
    let candidate = repository.join(relative);
    let ancestor = existing_ancestor(&candidate).ok_or_else(|| path_scope_error(raw_path))?;
    let canonical_ancestor =
        std::fs::canonicalize(ancestor).map_err(|_| path_scope_error(raw_path))?;
    if !canonical_ancestor.starts_with(repository) {
        return Err(path_scope_error(raw_path));
    }
    Ok(relative.to_string_lossy().replace('\\', "/"))
}

fn existing_ancestor(path: &Path) -> Option<PathBuf> {
    let mut current = path;
    loop {
        if current.exists() {
            return Some(current.to_path_buf());
        }
        current = current.parent()?;
    }
}

fn path_scope_error(path: &str) -> AppError {
    AppError::validation(
        "The requested file is outside the selected repository",
        format!("invalid repository-relative path: {path}"),
    )
}

fn parse_arguments<T: for<'de> Deserialize<'de>>(call: &ToolCall) -> Result<T, AppError> {
    serde_json::from_str(&call.arguments_json)
        .map_err(|error| AppError::validation("Tool arguments are invalid", error.to_string()))
}

fn parse_empty_arguments(call: &ToolCall) -> Result<(), AppError> {
    let value: Value = parse_arguments(call)?;
    if value.as_object().is_some_and(serde_json::Map::is_empty) {
        Ok(())
    } else {
        Err(AppError::validation(
            "This tool does not accept arguments",
            "expected an empty JSON object",
        ))
    }
}

fn execute(
    call: &ToolCall,
    name: &str,
    max_chars: usize,
    operation: impl FnOnce() -> Result<Value, AppError>,
) -> ToolExecutionResult {
    match operation() {
        Ok(value) => success_result(call, name, value, max_chars),
        Err(error) => ToolExecutionResult::error(&call.id, name, error.message),
    }
}

fn success_result(
    call: &ToolCall,
    name: &str,
    value: Value,
    max_chars: usize,
) -> ToolExecutionResult {
    let serialized = serde_json::to_string(&value).unwrap_or_else(|_| "{}".to_string());
    let was_truncated = serialized.chars().count() > max_chars;
    let content = serialized.chars().take(max_chars).collect();
    ToolExecutionResult {
        call_id: call.id.clone(),
        name: name.to_string(),
        status: ToolExecutionStatus::Success,
        content,
        structured_json: Some(serialized),
        warning: was_truncated.then(|| format!("tool result truncated to {max_chars} characters")),
    }
}

fn serialization_error(error: serde_json::Error) -> AppError {
    AppError::storage("Tool result could not be serialized", error.to_string())
}
