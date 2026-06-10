use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use rusqlite::{params, Connection, OptionalExtension};

use crate::error::AppError;
use crate::models::{
    ChangeStats, CreateTaskInput, CreateTaskSnapshotInput, Task, TaskSnapshot, TaskStatus,
};
use crate::storage::migrations::open_database;

pub fn create_task(database_path: &Path, input: CreateTaskInput) -> Result<Task, AppError> {
    let title = input.title.trim();
    if title.is_empty() {
        return Err(AppError::validation(
            "Task title is required",
            "create_task received an empty title",
        ));
    }

    let connection = open_database(database_path)?;

    let now = utc_timestamp();
    let task = Task {
        id: unique_id("task"),
        title: title.to_string(),
        status: TaskStatus::Active,
        created_at: now.clone(),
        updated_at: now,
        archived_at: None,
    };

    connection
        .execute(
            "INSERT INTO tasks (id, title, status, created_at, updated_at, archived_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![
                task.id,
                task.title,
                task_status_to_str(&task.status),
                task.created_at,
                task.updated_at,
                task.archived_at
            ],
        )
        .map_err(to_storage_error)?;

    Ok(task)
}

pub fn list_tasks(database_path: &Path) -> Result<Vec<Task>, AppError> {
    let connection = open_database(database_path)?;

    let mut statement = connection
        .prepare(
            "SELECT id, title, status, created_at, updated_at, archived_at
             FROM tasks
             ORDER BY updated_at DESC, created_at DESC",
        )
        .map_err(to_storage_error)?;

    let rows = statement
        .query_map([], map_task_row)
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;

    Ok(rows)
}

pub fn archive_task(database_path: &Path, task_id: String) -> Result<Task, AppError> {
    if task_id.trim().is_empty() {
        return Err(AppError::validation(
            "Task id is required",
            "archive_task received an empty task id",
        ));
    }

    let connection = open_database(database_path)?;

    let now = utc_timestamp();
    let changed = connection
        .execute(
            "UPDATE tasks
             SET status = 'archived', updated_at = ?1, archived_at = COALESCE(archived_at, ?1)
             WHERE id = ?2",
            params![now, task_id],
        )
        .map_err(to_storage_error)?;

    if changed == 0 {
        return Err(AppError::validation(
            "Task was not found",
            "archive_task could not find the requested task id",
        ));
    }

    get_task(&connection, task_id)
}

pub fn create_snapshot(
    database_path: &Path,
    input: CreateTaskSnapshotInput,
) -> Result<TaskSnapshot, AppError> {
    validate_snapshot_input(&input)?;

    let connection = open_database(database_path)?;

    let exists: Option<String> = connection
        .query_row(
            "SELECT id FROM tasks WHERE id = ?1",
            params![input.task_id],
            |row| row.get(0),
        )
        .optional()
        .map_err(to_storage_error)?;

    if exists.is_none() {
        return Err(AppError::validation(
            "Task was not found",
            "create_snapshot received an unknown task id",
        ));
    }

    let snapshot = TaskSnapshot {
        task_id: input.task_id,
        repository_path: input.repository_path,
        branch: input.branch,
        prompt: input.prompt,
        summary: input.summary,
        change_stats: input.change_stats,
        created_at: utc_timestamp(),
    };
    let change_stats_json =
        serde_json::to_string(&snapshot.change_stats).map_err(to_storage_error)?;

    connection
        .execute(
            "INSERT INTO task_snapshots
             (id, task_id, repository_path, branch, prompt, summary, change_stats, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                unique_id("snapshot"),
                snapshot.task_id,
                snapshot.repository_path,
                snapshot.branch,
                snapshot.prompt,
                snapshot.summary,
                change_stats_json,
                snapshot.created_at
            ],
        )
        .map_err(to_storage_error)?;

    Ok(snapshot)
}

pub fn list_snapshots(
    database_path: &Path,
    task_id: String,
) -> Result<Vec<TaskSnapshot>, AppError> {
    let connection = open_database(database_path)?;

    let mut statement = connection
        .prepare(
            "SELECT task_id, repository_path, branch, prompt, summary, change_stats, created_at
             FROM task_snapshots
             WHERE task_id = ?1
             ORDER BY created_at DESC",
        )
        .map_err(to_storage_error)?;

    let snapshots = statement
        .query_map(params![task_id], map_snapshot_row)
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;

    Ok(snapshots)
}

fn get_task(connection: &Connection, task_id: String) -> Result<Task, AppError> {
    connection
        .query_row(
            "SELECT id, title, status, created_at, updated_at, archived_at
             FROM tasks
             WHERE id = ?1",
            params![task_id],
            map_task_row,
        )
        .map_err(to_storage_error)
}

fn map_task_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<Task> {
    let status: String = row.get(2)?;

    Ok(Task {
        id: row.get(0)?,
        title: row.get(1)?,
        status: task_status_from_str(&status),
        created_at: row.get(3)?,
        updated_at: row.get(4)?,
        archived_at: row.get(5)?,
    })
}

fn map_snapshot_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<TaskSnapshot> {
    let change_stats_json: String = row.get(5)?;
    let change_stats = serde_json::from_str::<ChangeStats>(&change_stats_json)
        .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))?;

    Ok(TaskSnapshot {
        task_id: row.get(0)?,
        repository_path: row.get(1)?,
        branch: row.get(2)?,
        prompt: row.get(3)?,
        summary: row.get(4)?,
        change_stats,
        created_at: row.get(6)?,
    })
}

fn validate_snapshot_input(input: &CreateTaskSnapshotInput) -> Result<(), AppError> {
    if input.task_id.trim().is_empty() || input.repository_path.trim().is_empty() {
        return Err(AppError::validation(
            "Snapshot task and repository are required",
            "create_snapshot received an empty task id or repository path",
        ));
    }

    Ok(())
}

fn task_status_to_str(status: &TaskStatus) -> &'static str {
    match status {
        TaskStatus::Active => "active",
        TaskStatus::Archived => "archived",
    }
}

fn task_status_from_str(status: &str) -> TaskStatus {
    match status {
        "archived" => TaskStatus::Archived,
        _ => TaskStatus::Active,
    }
}

fn utc_timestamp() -> String {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs().to_string())
        .unwrap_or_else(|_| "0".to_string())
}

pub(crate) fn unique_id(prefix: &str) -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);

    format!("{prefix}-{nanos}")
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage("Local task storage failed", error.to_string())
}
