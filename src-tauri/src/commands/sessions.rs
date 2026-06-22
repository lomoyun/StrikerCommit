use std::path::PathBuf;

use tauri::Manager;

use crate::error::AppError;
use crate::models::{
    CreateManualReviewSessionInput, ManualReviewSessionResult, RefreshReviewSessionInput,
    ReviewSessionFileDiff, ReviewSessionInsight, ReviewSessionInsightScope,
    ReviewSessionInsightScopeKind, ReviewSessionShellResult, ReviewSessionSummary,
    ReviewSessionTurnDetail, SessionTurn,
};
use crate::repository::diff::get_file_diff;
use crate::repository::status::get_repository_status;
use crate::storage::{session_store, session_summary_store, session_turn_store};

#[tauri::command]
pub fn start_manual_review_session(
    app: tauri::AppHandle,
    input: CreateManualReviewSessionInput,
) -> Result<ManualReviewSessionResult, AppError> {
    let git_status = get_repository_status(input.repository_path.clone())?;
    session_store::start_manual_review_session(&database_path(&app)?, input, git_status)
}

#[tauri::command]
pub fn refresh_review_session(
    app: tauri::AppHandle,
    input: RefreshReviewSessionInput,
) -> Result<ManualReviewSessionResult, AppError> {
    let detail =
        session_store::get_review_session(&database_path(&app)?, input.review_session_id.clone())?;
    let git_status = get_repository_status(detail.detail.repository_path)?;

    session_store::refresh_review_session(
        &database_path(&app)?,
        input.review_session_id,
        git_status,
    )
}

#[tauri::command]
pub fn list_review_sessions(
    app: tauri::AppHandle,
    repository_path: Option<String>,
) -> Result<Vec<ReviewSessionSummary>, AppError> {
    session_summary_store::list_review_sessions(&database_path(&app)?, repository_path)
}

#[tauri::command]
pub fn get_review_session(
    app: tauri::AppHandle,
    review_session_id: String,
) -> Result<ManualReviewSessionResult, AppError> {
    session_store::get_review_session(&database_path(&app)?, review_session_id)
}

#[tauri::command]
pub fn get_review_session_shell(
    app: tauri::AppHandle,
    review_session_id: String,
) -> Result<ReviewSessionShellResult, AppError> {
    session_store::get_review_session_shell(&database_path(&app)?, review_session_id)
}

#[tauri::command]
pub fn list_review_session_turns(
    app: tauri::AppHandle,
    review_session_id: String,
) -> Result<Vec<SessionTurn>, AppError> {
    session_turn_store::list_review_session_turns(&database_path(&app)?, review_session_id)
}

#[tauri::command]
pub fn get_review_session_turn(
    app: tauri::AppHandle,
    review_session_id: String,
    turn_id: String,
) -> Result<SessionTurn, AppError> {
    session_turn_store::get_review_session_turn(&database_path(&app)?, review_session_id, turn_id)
}

#[tauri::command]
pub fn get_review_session_turn_detail(
    app: tauri::AppHandle,
    review_session_id: String,
    turn_id: String,
) -> Result<ReviewSessionTurnDetail, AppError> {
    let turn = session_turn_store::get_review_session_turn(
        &database_path(&app)?,
        review_session_id.clone(),
        turn_id,
    )?;
    Ok(ReviewSessionTurnDetail {
        session_id: review_session_id,
        turn,
    })
}

#[tauri::command]
pub fn get_review_session_file_diff(
    app: tauri::AppHandle,
    review_session_id: String,
    file_path: String,
    turn_id: Option<String>,
) -> Result<ReviewSessionFileDiff, AppError> {
    let database_path = database_path(&app)?;
    let repository_path =
        session_store::get_review_session_repository_path(&database_path, &review_session_id)?;
    let diff = get_file_diff(repository_path, file_path.clone())?;

    Ok(ReviewSessionFileDiff {
        session_id: review_session_id,
        turn_id,
        path: file_path,
        diff,
    })
}

#[tauri::command]
pub fn get_review_session_insight(
    app: tauri::AppHandle,
    scope: ReviewSessionInsightScope,
) -> Result<ReviewSessionInsight, AppError> {
    match scope.kind {
        ReviewSessionInsightScopeKind::Turn => turn_insight(&app, scope),
        ReviewSessionInsightScopeKind::File => file_insight(&app, scope),
        ReviewSessionInsightScopeKind::Session | ReviewSessionInsightScopeKind::WorkingTree => {
            session_insight(&app, scope)
        }
    }
}

fn database_path(app: &tauri::AppHandle) -> Result<PathBuf, AppError> {
    app.path()
        .app_data_dir()
        .map(|path| path.join("adw.sqlite"))
        .map_err(|error| {
            AppError::storage("Local session storage is unavailable", error.to_string())
        })
}

fn session_insight(
    app: &tauri::AppHandle,
    scope: ReviewSessionInsightScope,
) -> Result<ReviewSessionInsight, AppError> {
    let session_id = required_session_id(&scope)?;
    let shell = session_store::get_review_session_shell(&database_path(app)?, session_id)?.shell;
    let risks = shell
        .turns
        .iter()
        .flat_map(|turn| turn.changed_files.iter().map(|file| file.path.clone()))
        .take(4)
        .map(|path| format!("Review changes in {path}"))
        .collect::<Vec<_>>();

    Ok(ReviewSessionInsight {
        scope,
        summary: format!(
            "{} has {} changed files.",
            shell.title,
            shell.review_files.len()
        ),
        key_changes: shell
            .review_files
            .iter()
            .take(5)
            .map(|file| file.path.clone())
            .collect(),
        impact_areas: vec![shell.current_snapshot.branch],
        risk_level: risk_level(shell.review_files.len()),
        risks,
        suggested_verification: vec!["Run related tests before commit".to_string()],
        commit_message: None,
        prompt: None,
        warnings: Vec::new(),
    })
}

fn turn_insight(
    app: &tauri::AppHandle,
    scope: ReviewSessionInsightScope,
) -> Result<ReviewSessionInsight, AppError> {
    let session_id = required_session_id(&scope)?;
    let turn_id = scope.turn_id.clone().ok_or_else(|| {
        AppError::validation("Turn id is required", "turn insight scope missing turnId")
    })?;
    let turn =
        session_turn_store::get_review_session_turn(&database_path(app)?, session_id, turn_id)?;
    let analysis = turn.analysis_snapshot.clone();
    let prompt = prompt_for_turn(&turn);
    Ok(ReviewSessionInsight {
        scope,
        summary: turn.assistant_message_summary,
        key_changes: turn
            .changed_files
            .iter()
            .map(|file| file.path.clone())
            .collect(),
        impact_areas: Vec::new(),
        risk_level: risk_level(turn.changed_files.len()),
        risks: analysis
            .as_ref()
            .map(|item| item.risk_reasons.clone())
            .unwrap_or_default(),
        suggested_verification: analysis
            .map(|item| item.suggested_verification)
            .unwrap_or_else(|| vec!["Review selected turn changes".to_string()]),
        commit_message: None,
        prompt: Some(prompt),
        warnings: Vec::new(),
    })
}

fn prompt_for_turn(turn: &crate::models::SessionTurn) -> String {
    turn.events
        .iter()
        .find(|event| matches!(event.kind, crate::models::TurnEventKind::UserInput))
        .map(|event| event.excerpt.clone())
        .unwrap_or_else(|| turn.user_message_summary.clone())
}

fn file_insight(
    app: &tauri::AppHandle,
    scope: ReviewSessionInsightScope,
) -> Result<ReviewSessionInsight, AppError> {
    let file_path = scope.file_path.clone().ok_or_else(|| {
        AppError::validation(
            "File path is required",
            "file insight scope missing filePath",
        )
    })?;
    let mut insight = session_insight(app, scope)?;
    insight.summary = format!("Review focused changes for {file_path}.");
    insight.key_changes = vec![file_path];
    Ok(insight)
}

fn required_session_id(scope: &ReviewSessionInsightScope) -> Result<String, AppError> {
    scope.session_id.clone().ok_or_else(|| {
        AppError::validation(
            "Session id is required",
            "review insight scope missing sessionId",
        )
    })
}

fn risk_level(file_count: usize) -> String {
    if file_count >= 20 {
        "high"
    } else if file_count >= 5 {
        "medium"
    } else {
        "low"
    }
    .to_string()
}
