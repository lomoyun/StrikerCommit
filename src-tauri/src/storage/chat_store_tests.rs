// Tests for `storage::chat_store`.
//
// Mirrors `task_store_tests`: a temp sqlite path per test, the shared
// `unique_id` helper for unique file names, and round-trip assertions.

use rusqlite::Connection;

use crate::storage::chat_store::{append_message, create_session, list_messages, list_sessions};
use crate::storage::migrations::initialize_database;
use crate::storage::task_store::unique_id;

fn test_database_path(name: &str) -> std::path::PathBuf {
    std::env::temp_dir().join(format!(
        "striker-commit-{name}-{}.sqlite",
        unique_id("test")
    ))
}

#[test]
fn chat_migration_is_idempotent_and_records_version_6() {
    let path = test_database_path("chat-migration");

    initialize_database(&path).expect("fresh migration should work");
    initialize_database(&path).expect("second migration should work");

    let connection = Connection::open(&path).expect("test database should open");
    let version_count: u32 = connection
        .query_row("SELECT COUNT(*) FROM schema_migrations", [], |row| {
            row.get(0)
        })
        .expect("schema_migrations should exist");

    assert_eq!(10, version_count, "latest schema version should be recorded");
}

#[test]
fn chat_session_create_list_round_trip() {
    let path = test_database_path("chat-sessions");

    let a = create_session(&path, "First turn").expect("session a");
    let b = create_session(&path, "Second turn").expect("session b");

    let sessions = list_sessions(&path).expect("sessions list");
    assert_eq!(2, sessions.len(), "both sessions should list");

    // Both ids must be present; ordering is by `updated_at` (second
    // resolution) so two sessions created in the same second may tie.
    // We assert membership rather than a fixed order.
    let ids: Vec<String> = sessions.iter().map(|s| s.id.clone()).collect();
    assert!(ids.contains(&a.id), "session a should be in the list");
    assert!(ids.contains(&b.id), "session b should be in the list");

    // Titles round-trip correctly.
    let titles: Vec<String> = sessions.iter().map(|s| s.title.clone()).collect();
    assert!(titles.contains(&"First turn".to_string()));
    assert!(titles.contains(&"Second turn".to_string()));
}

#[test]
fn chat_append_and_list_messages_round_trip() {
    let path = test_database_path("chat-messages");

    let session = create_session(&path, "Hello").expect("session");
    append_message(&path, &session.id, "user", "Hello", 0).expect("append user");
    append_message(&path, &session.id, "assistant", "Hello from ADW agent.", 1)
        .expect("append assistant");

    let messages = list_messages(&path, &session.id).expect("messages list");
    assert_eq!(2, messages.len(), "both messages should list");
    assert_eq!("user", messages[0].role);
    assert_eq!("Hello", messages[0].content);
    assert_eq!(0, messages[0].sequence);
    assert_eq!("assistant", messages[1].role);
    assert_eq!("Hello from ADW agent.", messages[1].content);
    assert_eq!(1, messages[1].sequence);
}

#[test]
fn chat_append_rejects_unknown_session() {
    let path = test_database_path("chat-unknown");

    let result = append_message(&path, "does-not-exist", "user", "hi", 0);
    assert!(
        result.is_err(),
        "appending to an unknown session should fail"
    );
}

#[test]
fn chat_list_messages_returns_empty_for_unknown_session() {
    let path = test_database_path("chat-empty");

    // Ensure the schema exists before querying.
    create_session(&path, "seed").expect("seed session");

    let messages = list_messages(&path, "no-such-session").expect("list should not error");
    assert!(
        messages.is_empty(),
        "unknown session should yield empty list"
    );
}

#[test]
fn chat_create_session_rejects_empty_title() {
    let path = test_database_path("chat-empty-title");

    assert!(
        create_session(&path, "   ").is_err(),
        "blank title should fail"
    );
}
