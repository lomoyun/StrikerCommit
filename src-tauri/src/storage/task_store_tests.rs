use rusqlite::Connection;

use crate::models::{ChangeStats, CreateTaskInput, CreateTaskSnapshotInput, TaskStatus};
use crate::storage::migrations::initialize_database;
use crate::storage::task_store::{
    archive_task, create_snapshot, create_task, list_snapshots, list_tasks, unique_id,
};

fn test_database_path(name: &str) -> std::path::PathBuf {
    std::env::temp_dir().join(format!(
        "striker-commit-{name}-{}.sqlite",
        unique_id("test")
    ))
}

#[test]
fn migrations_are_idempotent() {
    let path = test_database_path("migration");

    initialize_database(&path).expect("fresh migration should work");
    initialize_database(&path).expect("second migration should work");

    let connection = Connection::open(&path).expect("test database should open");
    let version_count: u32 = connection
        .query_row("SELECT COUNT(*) FROM schema_migrations", [], |row| {
            row.get(0)
        })
        .expect("schema_migrations should exist");

    assert_eq!(10, version_count);
}

#[test]
fn task_create_list_and_archive_round_trip() {
    let path = test_database_path("tasks");
    let task = create_task(
        &path,
        CreateTaskInput {
            title: "Implement timeline".to_string(),
        },
    )
    .expect("task should be created");

    let tasks = list_tasks(&path).expect("tasks should list");
    assert_eq!(1, tasks.len());
    assert_eq!("Implement timeline", tasks[0].title);
    assert_eq!(TaskStatus::Active, tasks[0].status);

    let archived = archive_task(&path, task.id).expect("task should archive");
    assert_eq!(TaskStatus::Archived, archived.status);
    assert!(archived.archived_at.is_some());
}

#[test]
fn snapshot_write_and_read_round_trip() {
    let path = test_database_path("snapshots");
    let task = create_task(
        &path,
        CreateTaskInput {
            title: "Snapshot task".to_string(),
        },
    )
    .expect("task should be created");

    let snapshot = create_snapshot(
        &path,
        CreateTaskSnapshotInput {
            task_id: task.id.clone(),
            repository_path: "E:\\projects\\StrikerCommit".to_string(),
            branch: "main".to_string(),
            prompt: Some("continue".to_string()),
            summary: Some("minimal snapshot".to_string()),
            change_stats: ChangeStats {
                changed_files: 3,
                additions: 12,
                deletions: 4,
            },
        },
    )
    .expect("snapshot should be created");

    let snapshots = list_snapshots(&path, task.id).expect("snapshots should list");
    assert_eq!(1, snapshots.len());
    assert_eq!(snapshot.repository_path, snapshots[0].repository_path);
    assert_eq!(3, snapshots[0].change_stats.changed_files);
}
