use std::fs::File;
use std::io::Write;

use crate::codex_turns::parse_turns;
use crate::models::{FileChange, FileChangeStatus};

#[test]
fn parses_codex_turns_with_commands_and_files() {
    let path = std::env::temp_dir().join("striker-commit-codex-turns.jsonl");
    let mut file = File::create(&path).expect("fixture should create");
    writeln!(
        file,
        r##"{{"payload":{{"role":"user","content":"# AGENTS.md instructions for E:\\repo"}}}}"##
    )
    .expect("agents line");
    writeln!(
        file,
        r#"{{"payload":{{"role":"user","content":"fix src/app/App.tsx with token=secret-value"}}}}"#
    )
    .expect("user line");
    writeln!(
        file,
        r#"{{"payload":{{"role":"assistant","content":"updated src/app/App.tsx","command":"npm run lint"}}}}"#
    )
    .expect("assistant line");
    writeln!(
        file,
        r#"{{"payload":{{"role":"assistant","type":"reasoning_summary","content":"Reasoning summary: checked loader state"}}}}"#
    )
    .expect("reasoning summary line");
    writeln!(
        file,
        r#"{{"payload":{{"role":"user","content":"check docs/session-turn-timeline.md"}}}}"#
    )
    .expect("second user line");

    let turns = parse_turns(
        &path,
        "session-1",
        &[FileChange {
            path: "src/app/App.tsx".to_string(),
            status: FileChangeStatus::Modified,
            is_binary: false,
            additions: 4,
            deletions: 1,
        }],
    )
    .expect("turns should parse");

    assert_eq!(2, turns.len());
    assert!(turns[0]
        .user_message_summary
        .starts_with("fix src/app/App.tsx"));
    assert_eq!(1, turns[0].commands.len());
    assert_eq!("src/app/App.tsx", turns[0].changed_files[0].path);
    assert_eq!(1, turns[0].event_counts.context_injection);
    assert_eq!(1, turns[0].event_counts.user_input);
    assert_eq!(1, turns[0].event_counts.agent_message);
    assert_eq!(1, turns[0].event_counts.tool_call);
    assert_eq!(1, turns[0].event_counts.reasoning_summary);
    assert_eq!(5, turns[0].events.len());
    assert!(matches!(
        turns[0].events[0].kind,
        crate::models::TurnEventKind::ContextInjection
    ));
    assert_eq!(3, turns[0].transcript.len());
    assert!(turns[0].transcript[0].redacted);
    assert!(turns[0].transcript[0].excerpt.contains("[redacted]"));
    assert_eq!("session-1:turn:2", turns[1].id);
}
