use rusqlite::{params, Connection};

use crate::error::AppError;
use crate::models::{FileChange, SessionTurn, TurnDiffSnapshot, TurnEventCounts, TurnFileChange};
use crate::repository::diff::get_file_diff;
use crate::storage::task_store::unique_id;
use crate::turn_analysis::build_turn_analysis;

const MAX_DIFF_SNAPSHOT_FILES: usize = 20;

pub fn find_turns(
    connection: &Connection,
    review_session_id: &str,
) -> Result<Vec<SessionTurn>, AppError> {
    let turns_json = connection
        .query_row(
            "SELECT turns_json FROM review_sessions WHERE id = ?1",
            params![review_session_id],
            |row| row.get::<_, String>(0),
        )
        .map_err(to_storage_error)?;

    serde_json::from_str(&turns_json).map_err(to_storage_error)
}

pub fn normalize_turns(
    review_session_id: &str,
    turns: Vec<SessionTurn>,
    fallback_user: &str,
    fallback_assistant: &str,
    repository_path: &str,
    changes: &[FileChange],
    now: &str,
) -> Result<Vec<SessionTurn>, AppError> {
    let mut normalized = if turns.is_empty() {
        vec![synthetic_turn(
            review_session_id,
            1,
            fallback_user,
            fallback_assistant,
            repository_path,
            changes,
            now,
            "manual snapshot",
        )]
    } else {
        turns
            .into_iter()
            .enumerate()
            .map(|(index, turn)| {
                normalize_turn(
                    review_session_id,
                    index as u32 + 1,
                    turn,
                    repository_path,
                    now,
                )
            })
            .collect()
    };

    if !changes.is_empty() && normalized.iter().all(|turn| turn.changed_files.is_empty()) {
        normalized.push(synthetic_turn(
            review_session_id,
            normalized.len() as u32 + 1,
            "Unassigned Changes",
            "Changed files could not be linked to a specific turn",
            repository_path,
            changes,
            now,
            "unassigned",
        ));
    }

    serde_json::to_string(&normalized).map_err(to_storage_error)?;
    Ok(normalized)
}

pub fn append_refresh_turn(
    review_session_id: &str,
    mut turns: Vec<SessionTurn>,
    repository_path: &str,
    changes: &[FileChange],
    now: &str,
) -> Result<Vec<SessionTurn>, AppError> {
    turns.push(synthetic_turn(
        review_session_id,
        turns.len() as u32 + 1,
        "Snapshot refreshed",
        "Current repository snapshot captured",
        repository_path,
        changes,
        now,
        "detected from git snapshot",
    ));
    serde_json::to_string(&turns).map_err(to_storage_error)?;
    Ok(turns)
}

fn normalize_turn(
    review_session_id: &str,
    index: u32,
    mut turn: SessionTurn,
    repository_path: &str,
    now: &str,
) -> SessionTurn {
    turn.session_id = review_session_id.to_string();
    turn.index = index;
    if turn.id.trim().is_empty() {
        turn.id = unique_id("turn");
    }
    if turn.started_at.trim().is_empty() {
        turn.started_at = now.to_string();
    }
    if turn.status.trim().is_empty() {
        turn.status = "completed".to_string();
    }
    attach_diff_snapshots(repository_path, &mut turn.changed_files, now);
    turn.event_counts = TurnEventCounts::from_events(&turn.events);
    if turn.analysis_snapshot.is_none() {
        turn.analysis_snapshot = Some(build_turn_analysis(&turn.changed_files, now));
    }
    turn
}

fn synthetic_turn(
    review_session_id: &str,
    index: u32,
    user_summary: &str,
    assistant_summary: &str,
    repository_path: &str,
    changes: &[FileChange],
    now: &str,
    reason: &str,
) -> SessionTurn {
    let mut changed_files = changes
        .iter()
        .map(|change| TurnFileChange {
            path: change.path.clone(),
            status: change.status.clone(),
            additions: change.additions,
            deletions: change.deletions,
            reason: Some(reason.to_string()),
            diff_snapshot: None,
        })
        .collect::<Vec<_>>();
    attach_diff_snapshots(repository_path, &mut changed_files, now);
    let analysis_snapshot = build_turn_analysis(&changed_files, now);

    SessionTurn {
        id: format!("{review_session_id}:turn:{index}"),
        session_id: review_session_id.to_string(),
        index,
        user_message_summary: user_summary.to_string(),
        assistant_message_summary: assistant_summary.to_string(),
        started_at: now.to_string(),
        ended_at: None,
        commands: Vec::new(),
        changed_files,
        transcript: Vec::new(),
        events: Vec::new(),
        event_counts: TurnEventCounts::default(),
        analysis_snapshot: Some(analysis_snapshot),
        status: "completed".to_string(),
    }
}

fn attach_diff_snapshots(repository_path: &str, files: &mut [TurnFileChange], now: &str) {
    if files.len() > MAX_DIFF_SNAPSHOT_FILES {
        for file in files {
            file.diff_snapshot = Some(TurnDiffSnapshot {
                source: "skippedTooManyFiles".to_string(),
                captured_at: now.to_string(),
                diff: None,
                warning: Some(
                    "Diff snapshot skipped because this turn changed too many files".to_string(),
                ),
            });
        }
        return;
    }

    for file in files {
        if file.diff_snapshot.is_some() {
            continue;
        }
        file.diff_snapshot = Some(
            match get_file_diff(repository_path.to_string(), file.path.clone()) {
                Ok(diff) => TurnDiffSnapshot {
                    source: "workingTreeAtCapture".to_string(),
                    captured_at: now.to_string(),
                    diff: Some(diff),
                    warning: None,
                },
                Err(error) => TurnDiffSnapshot {
                    source: "unavailable".to_string(),
                    captured_at: now.to_string(),
                    diff: None,
                    warning: Some(error.message),
                },
            },
        );
    }
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage("Local session turn storage failed", error.to_string())
}
