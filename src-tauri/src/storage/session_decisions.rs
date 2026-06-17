use rusqlite::{params, Connection};

use crate::error::AppError;
use crate::models::{FileChange, ReviewFileDecisionRecord};
use crate::storage::session_classification::{group_for, role_for, status_to_str};

pub fn upsert_decisions(
    connection: &Connection,
    review_session_id: &str,
    changes: &[FileChange],
    now: &str,
) -> Result<(), AppError> {
    for change in changes {
        connection.execute(
            "INSERT INTO review_file_decisions
             (review_session_id, path, status, group_name, role, decision, reason, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, COALESCE((SELECT decision FROM review_file_decisions WHERE review_session_id = ?1 AND path = ?2), 'pending'), NULL, ?6)
             ON CONFLICT(review_session_id, path) DO UPDATE SET status = excluded.status, group_name = excluded.group_name, role = excluded.role, updated_at = excluded.updated_at",
            params![review_session_id, change.path, status_to_str(&change.status), group_for(&change.path), role_for(&change.path), now],
        ).map_err(to_storage_error)?;
    }

    Ok(())
}

pub fn list_decisions(
    connection: &Connection,
    review_session_id: &str,
) -> Result<Vec<ReviewFileDecisionRecord>, AppError> {
    let mut statement = connection
        .prepare(
            "SELECT path, status, group_name, role, decision, reason, updated_at
         FROM review_file_decisions
         WHERE review_session_id = ?1
         ORDER BY path ASC",
        )
        .map_err(to_storage_error)?;

    let decisions = statement
        .query_map(params![review_session_id], |row| {
            Ok(ReviewFileDecisionRecord {
                path: row.get(0)?,
                status: row.get(1)?,
                group_name: row.get(2)?,
                role: row.get(3)?,
                decision: row.get(4)?,
                reason: row.get(5)?,
                updated_at: row.get(6)?,
            })
        })
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;

    Ok(decisions)
}

fn to_storage_error(error: impl std::error::Error) -> AppError {
    AppError::storage("Local session decision storage failed", error.to_string())
}
