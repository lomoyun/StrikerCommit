use std::path::Path;

use rusqlite::{params, Connection, OptionalExtension};

use crate::error::AppError;
use crate::models::{
    BranchCycleWorkspaceRecord, BranchCycleWorkspaceState, LoadBranchCycleWorkspaceInput,
    SaveBranchCycleWorkspaceInput, BRANCH_CYCLE_WORKSPACE_STATE_VERSION,
};
use crate::storage::agent_values::utc_timestamp;
use crate::storage::migrations::open_database;

pub fn load(
    database_path: &Path,
    input: LoadBranchCycleWorkspaceInput,
) -> Result<BranchCycleWorkspaceRecord, AppError> {
    validate_scope(
        &input.repository_path,
        &input.branch_name,
        &input.cycle_base_commit,
        &input.head_commit,
    )?;
    let repository_path = normalize_repository_path(&input.repository_path);
    let connection = open_database(database_path)?;
    let stored = match load_exact(&connection, &repository_path, &input)? {
        Some(record) => Some(record),
        None => load_latest(&connection, &repository_path, &input.branch_name)?,
    };

    Ok(match stored {
        Some(mut record) => {
            record.stale = record.cycle_base_commit != input.cycle_base_commit
                || record.source_head_commit != input.head_commit;
            record
        }
        None => empty_record(repository_path, input),
    })
}

pub fn save(
    database_path: &Path,
    input: SaveBranchCycleWorkspaceInput,
) -> Result<BranchCycleWorkspaceRecord, AppError> {
    validate_scope(
        &input.repository_path,
        &input.branch_name,
        &input.cycle_base_commit,
        &input.head_commit,
    )?;
    validate_state(&input.state)?;
    let repository_path = normalize_repository_path(&input.repository_path);
    let state_json = serde_json::to_string(&input.state).map_err(to_storage_error)?;
    let now = utc_timestamp();
    let mut connection = open_database(database_path)?;
    let transaction = connection.transaction().map_err(to_storage_error)?;
    transaction
        .execute(
            "INSERT INTO branch_cycle_workspace_state
             (repository_path,branch_name,cycle_base_commit,source_head_commit,state_json,created_at,updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?6)
             ON CONFLICT(repository_path,branch_name,cycle_base_commit) DO UPDATE SET
               source_head_commit=excluded.source_head_commit,
               state_json=excluded.state_json,
               updated_at=excluded.updated_at",
            params![
                repository_path,
                input.branch_name,
                input.cycle_base_commit,
                input.head_commit,
                state_json,
                now,
            ],
        )
        .map_err(to_storage_error)?;
    transaction.commit().map_err(to_storage_error)?;
    load(
        database_path,
        LoadBranchCycleWorkspaceInput {
            repository_path,
            branch_name: input.branch_name,
            cycle_base_commit: input.cycle_base_commit,
            head_commit: input.head_commit,
        },
    )
}

fn load_exact(
    connection: &Connection,
    repository_path: &str,
    input: &LoadBranchCycleWorkspaceInput,
) -> Result<Option<BranchCycleWorkspaceRecord>, AppError> {
    load_row(
        connection,
        "SELECT repository_path,branch_name,cycle_base_commit,source_head_commit,state_json,created_at,updated_at
         FROM branch_cycle_workspace_state
         WHERE repository_path=?1 AND branch_name=?2 AND cycle_base_commit=?3",
        params![repository_path, input.branch_name, input.cycle_base_commit],
    )
}

fn load_latest(
    connection: &Connection,
    repository_path: &str,
    branch_name: &str,
) -> Result<Option<BranchCycleWorkspaceRecord>, AppError> {
    load_row(
        connection,
        "SELECT repository_path,branch_name,cycle_base_commit,source_head_commit,state_json,created_at,updated_at
         FROM branch_cycle_workspace_state
         WHERE repository_path=?1 AND branch_name=?2
         ORDER BY updated_at DESC LIMIT 1",
        params![repository_path, branch_name],
    )
}

fn load_row<P: rusqlite::Params>(
    connection: &Connection,
    sql: &str,
    parameters: P,
) -> Result<Option<BranchCycleWorkspaceRecord>, AppError> {
    connection
        .query_row(sql, parameters, |row| {
            let state_json: String = row.get(4)?;
            let state = serde_json::from_str(&state_json).map_err(|error| {
                rusqlite::Error::FromSqlConversionFailure(
                    4,
                    rusqlite::types::Type::Text,
                    Box::new(error),
                )
            })?;
            Ok(BranchCycleWorkspaceRecord {
                repository_path: row.get(0)?,
                branch_name: row.get(1)?,
                cycle_base_commit: row.get(2)?,
                source_head_commit: row.get(3)?,
                state,
                stale: false,
                persisted: true,
                created_at: row.get(5)?,
                updated_at: row.get(6)?,
            })
        })
        .optional()
        .map_err(to_storage_error)
}

fn empty_record(
    repository_path: String,
    input: LoadBranchCycleWorkspaceInput,
) -> BranchCycleWorkspaceRecord {
    BranchCycleWorkspaceRecord {
        repository_path,
        branch_name: input.branch_name,
        cycle_base_commit: input.cycle_base_commit,
        source_head_commit: input.head_commit,
        state: BranchCycleWorkspaceState::empty(),
        stale: false,
        persisted: false,
        created_at: String::new(),
        updated_at: String::new(),
    }
}

fn validate_scope(repository: &str, branch: &str, base: &str, head: &str) -> Result<(), AppError> {
    if [repository, branch, base, head]
        .iter()
        .any(|value| value.trim().is_empty())
    {
        return Err(AppError::validation(
            "Branch Cycle workspace scope is incomplete",
            "repositoryPath, branchName, cycleBaseCommit, and headCommit are required",
        ));
    }
    Ok(())
}

fn validate_state(state: &BranchCycleWorkspaceState) -> Result<(), AppError> {
    if state.version != BRANCH_CYCLE_WORKSPACE_STATE_VERSION {
        return Err(AppError::validation(
            "Unsupported Branch Cycle workspace state version",
            format!("expected version {BRANCH_CYCLE_WORKSPACE_STATE_VERSION}"),
        ));
    }
    if state.readiness_acknowledgements.iter().any(|item| {
        item.id.trim().is_empty()
            || item.finding_id.trim().is_empty()
            || item.reason.trim().is_empty()
            || item.created_at.trim().is_empty()
            || !valid_evidence_level(&item.previous_evidence_level)
    }) {
        return Err(AppError::validation(
            "Risk acknowledgement requires a reason",
            "findingId and reason cannot be empty",
        ));
    }
    if state.attribution_assignments.iter().any(|item| {
        item.file_path.trim().is_empty()
            || item.id.trim().is_empty()
            || item.session_id.trim().is_empty()
            || item.reason.trim().is_empty()
            || item.created_at.trim().is_empty()
            || !valid_evidence_level(&item.previous_evidence_level)
    }) {
        return Err(AppError::validation(
            "Attribution assignment is incomplete",
            "filePath, sessionId, and reason are required",
        ));
    }
    Ok(())
}

fn valid_evidence_level(level: &str) -> bool {
    matches!(
        level,
        "known" | "captured" | "assigned" | "scanned" | "inferred" | "unknown"
    )
}

fn normalize_repository_path(path: &str) -> String {
    let normalized = path
        .trim()
        .replace('\\', "/")
        .trim_end_matches('/')
        .to_string();
    if cfg!(windows) {
        normalized.to_lowercase()
    } else {
        normalized
    }
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage(
        "Local Branch Cycle workspace storage failed",
        error.to_string(),
    )
}
