use crate::models::{FileChange, GitSnapshotRecord, ReviewSessionDetails, ReviewSessionSummary};

pub fn map_summary_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ReviewSessionSummary> {
    Ok(ReviewSessionSummary {
        id: row.get(0)?,
        title: row.get(1)?,
        status: row.get(2)?,
        repository_path: row.get(3)?,
        branch: row.get(4)?,
        head_commit: row.get(5)?,
        base_commit: row.get(6)?,
        is_dirty: row.get::<_, i64>(7)? != 0,
        file_count: row.get(8)?,
        additions: row.get(9)?,
        deletions: row.get(10)?,
        turn_count: row.get(11)?,
        updated_at: row.get(12)?,
        agent_name: row.get(13)?,
        agent_source: row.get(14)?,
    })
}

pub fn map_detail_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<ReviewSessionDetails> {
    Ok(ReviewSessionDetails {
        id: row.get(0)?,
        status: row.get(1)?,
        created_at: row.get(2)?,
        updated_at: row.get(3)?,
        agent_session_id: row.get(4)?,
        title: row.get(5)?,
        prompt: row.get(6)?,
        agent_name: row.get(7)?,
        agent_source: row.get(8)?,
        repository_path: row.get(9)?,
        branch_at_start: row.get(10)?,
        base_commit: row.get(11)?,
        agent_status: row.get(12)?,
        started_at: row.get(13)?,
        ended_at: row.get(14)?,
        before_snapshot: snapshot_from_row(row, 15)?,
        current_snapshot: snapshot_from_row(row, 22)?,
        review_files: Vec::new(),
        turns: Vec::new(),
    })
}

fn snapshot_from_row(
    row: &rusqlite::Row<'_>,
    offset: usize,
) -> rusqlite::Result<GitSnapshotRecord> {
    let changes_json: String = row.get(offset + 5)?;
    Ok(GitSnapshotRecord {
        id: row.get(offset)?,
        repository_path: row.get(offset + 1)?,
        branch: row.get(offset + 2)?,
        head_commit: row.get(offset + 3)?,
        is_dirty: row.get::<_, i64>(offset + 4)? != 0,
        changed_files: parse_changes(&changes_json)?,
        captured_at: row.get(offset + 6)?,
    })
}

fn parse_changes(value: &str) -> rusqlite::Result<Vec<FileChange>> {
    serde_json::from_str(value)
        .map_err(|error| rusqlite::Error::ToSqlConversionFailure(Box::new(error)))
}
