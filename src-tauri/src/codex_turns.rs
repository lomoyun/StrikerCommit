use std::fs::File;
use std::io::{BufRead, BufReader};
use std::path::Path;

use serde_json::Value;

use crate::codex_path_mentions::collect_paths;
use crate::codex_session_files::find_session_file;
use crate::codex_sessions;
use crate::error::AppError;
use crate::models::{
    CodexSessionSummary, FileChange, FileChangeStatus, SessionTurn, TurnCommand, TurnFileChange,
    TurnTranscriptEntry,
};
use crate::transcript_redaction::transcript_entry;

const MAX_LINES_PER_FILE: usize = 5000;
const SUMMARY_LIMIT: usize = 160;

pub struct CodexSessionImport {
    pub summary: CodexSessionSummary,
    pub turns: Vec<SessionTurn>,
}

#[derive(Default)]
struct TurnDraft {
    user_summary: String,
    assistant_summary: String,
    commands: Vec<TurnCommand>,
    paths: Vec<String>,
    transcript: Vec<TurnTranscriptEntry>,
    started_at: String,
    status: String,
}

pub fn latest_import_for_repository(
    repository_path: &str,
    current_changes: &[FileChange],
) -> Result<CodexSessionImport, AppError> {
    let summary = codex_sessions::latest_for_repository(repository_path)?;
    let path = find_session_file(&summary.id)?;
    let turns = parse_turns(&path, &summary.id, current_changes)?;

    Ok(CodexSessionImport { summary, turns })
}

pub(crate) fn parse_turns(
    path: &Path,
    session_id: &str,
    current_changes: &[FileChange],
) -> Result<Vec<SessionTurn>, AppError> {
    let file = File::open(path).map_err(to_scan_error)?;
    let mut drafts = Vec::new();
    let mut current: Option<TurnDraft> = None;

    for line in BufReader::new(file).lines().take(MAX_LINES_PER_FILE) {
        let value = parse_json_line(&line.map_err(to_scan_error)?)?;
        read_event(&mut current, &mut drafts, &value);
    }
    if let Some(turn) = current {
        drafts.push(turn);
    }

    Ok(drafts
        .into_iter()
        .enumerate()
        .map(|(index, draft)| build_turn(session_id, index as u32 + 1, draft, current_changes))
        .collect())
}

fn read_event(current: &mut Option<TurnDraft>, drafts: &mut Vec<TurnDraft>, value: &Value) {
    let payload = value.get("payload").unwrap_or(value);
    if is_message_role(value, payload, "user") {
        if let Some(turn) = current.take() {
            drafts.push(turn);
        }
        let timestamp = timestamp(value, payload);
        *current = Some(TurnDraft {
            user_summary: summarize_value(payload),
            transcript: vec![transcript_entry("user", payload, Some(timestamp.clone()))],
            started_at: timestamp,
            status: "edited".to_string(),
            ..TurnDraft::default()
        });
    } else if is_message_role(value, payload, "assistant") {
        let turn = current.get_or_insert_with(TurnDraft::default);
        if turn.assistant_summary.is_empty() {
            turn.assistant_summary = summarize_value(payload);
        }
        turn.transcript.push(transcript_entry(
            "assistant",
            payload,
            Some(timestamp(value, payload)),
        ));
    }

    if let Some(turn) = current {
        collect_commands(payload, &mut turn.commands);
        collect_paths(payload, &mut turn.paths);
        if turn
            .commands
            .iter()
            .any(|command| command.status == "failed")
        {
            turn.status = "failed".to_string();
        } else if turn
            .commands
            .iter()
            .any(|command| command.command.contains("test"))
        {
            turn.status = "tested".to_string();
        }
    }
}

fn build_turn(
    session_id: &str,
    index: u32,
    draft: TurnDraft,
    current_changes: &[FileChange],
) -> SessionTurn {
    SessionTurn {
        id: format!("{session_id}:turn:{index}"),
        session_id: session_id.to_string(),
        index,
        user_message_summary: fallback(draft.user_summary, "Imported Codex turn"),
        assistant_message_summary: fallback(
            draft.assistant_summary,
            "No assistant summary captured",
        ),
        started_at: draft.started_at,
        ended_at: None,
        commands: draft.commands,
        changed_files: paths_to_changes(draft.paths, current_changes),
        transcript: draft.transcript,
        analysis_snapshot: None,
        status: fallback(draft.status, "completed"),
    }
}

fn paths_to_changes(paths: Vec<String>, current_changes: &[FileChange]) -> Vec<TurnFileChange> {
    let mut unique = Vec::<String>::new();
    for path in paths {
        if !unique.iter().any(|existing| existing == &path) {
            unique.push(path);
        }
    }

    unique
        .into_iter()
        .map(|path| {
            let current = current_changes.iter().find(|change| change.path == path);
            TurnFileChange {
                path,
                status: current
                    .map(|change| change.status.clone())
                    .unwrap_or(FileChangeStatus::Modified),
                additions: current.map(|change| change.additions).unwrap_or_default(),
                deletions: current.map(|change| change.deletions).unwrap_or_default(),
                reason: Some("mentioned in session log".to_string()),
                diff_snapshot: None,
            }
        })
        .collect()
}

fn is_message_role(value: &Value, payload: &Value, expected: &str) -> bool {
    message_role(value, payload).is_some_and(|role| role == expected)
}

fn message_role(value: &Value, payload: &Value) -> Option<String> {
    string_field(payload, "role")
        .or_else(|| {
            payload
                .get("item")
                .and_then(|item| string_field(item, "role"))
        })
        .or_else(|| string_field(value, "role"))
}

fn collect_commands(value: &Value, commands: &mut Vec<TurnCommand>) {
    match value {
        Value::Object(map) => {
            if let Some(command) = map.get("command").and_then(Value::as_str) {
                commands.push(TurnCommand {
                    command: command.to_string(),
                    status: command_status(value),
                    exit_code: None,
                    output_summary: None,
                });
            }
            for child in map.values() {
                collect_commands(child, commands);
            }
        }
        Value::Array(items) => {
            for child in items {
                collect_commands(child, commands);
            }
        }
        _ => {}
    }
}

fn summarize_value(value: &Value) -> String {
    let mut parts = Vec::new();
    collect_text(value, &mut parts);
    summarize(&parts.join(" "))
}

fn collect_text(value: &Value, parts: &mut Vec<String>) {
    match value {
        Value::String(text) => parts.push(text.clone()),
        Value::Object(map) => {
            for (key, child) in map {
                if !["auth", "token", "role", "type", "command"].contains(&key.as_str()) {
                    collect_text(child, parts);
                }
            }
        }
        Value::Array(items) => {
            for child in items {
                collect_text(child, parts);
            }
        }
        _ => {}
    }
}

fn summarize(value: &str) -> String {
    let clean = value.split_whitespace().collect::<Vec<_>>().join(" ");
    clean.chars().take(SUMMARY_LIMIT).collect()
}

fn command_status(value: &Value) -> String {
    if value.to_string().contains("\"exit_code\":0") || value.to_string().contains("\"exitCode\":0")
    {
        "success".to_string()
    } else if value.to_string().contains("failed") {
        "failed".to_string()
    } else {
        "unknown".to_string()
    }
}

fn timestamp(value: &Value, payload: &Value) -> String {
    string_field(payload, "timestamp")
        .or_else(|| string_field(value, "timestamp"))
        .unwrap_or_default()
}

fn string_field(value: &Value, key: &str) -> Option<String> {
    value
        .get(key)
        .and_then(Value::as_str)
        .map(ToString::to_string)
}

fn fallback(value: String, fallback: &str) -> String {
    if value.trim().is_empty() {
        fallback.to_string()
    } else {
        value
    }
}

fn parse_json_line(line: &str) -> Result<Value, AppError> {
    serde_json::from_str(line).map_err(|error| {
        AppError::validation("Codex session file is not valid JSONL", error.to_string())
    })
}

fn to_scan_error(error: impl std::error::Error) -> AppError {
    AppError::repository_access("Codex session turn scan failed", error.to_string())
}
