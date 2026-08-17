mod chat;
mod cleanup;
mod codex_path_mentions;
mod codex_session_files;
mod codex_sessions;
mod codex_turns;
#[cfg(test)]
mod codex_turns_tests;
mod commands;
mod commit;
mod error;
mod models;
mod repository;
mod storage;
mod summary;
mod transcript_redaction;
mod turn_analysis;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(chat::commands::new_registry())
        .invoke_handler(tauri::generate_handler![
            chat::commands::cancel_chat,
            chat::commands::start_chat,
            chat::commands::list_chat_sessions,
            chat::commands::get_chat_session,
            commands::app::app_health,
            commands::cleanup::analyze_cleanup,
            commands::codex_sessions::import_latest_codex_session,
            commands::codex_sessions::list_codex_sessions,
            commands::commit::generate_commit_plan,
            commands::commit::generate_commit_suggestion,
            commands::sessions::get_review_session_file_diff,
            commands::sessions::get_review_session_insight,
            commands::sessions::get_review_session_shell,
            commands::sessions::get_review_session_turn,
            commands::sessions::get_review_session_turn_detail,
            commands::sessions::get_review_session,
            commands::sessions::list_review_session_turns,
            commands::sessions::list_review_sessions,
            commands::sessions::refresh_review_session,
            commands::sessions::start_manual_review_session,
            commands::tasks::archive_task,
            commands::tasks::create_task,
            commands::tasks::create_task_snapshot,
            commands::summary::generate_summary,
            commands::repository::get_file_diff,
            commands::repository::get_git_branch_log,
            commands::repository::get_git_visualization,
            commands::repository::get_repository_status,
            commands::repository::switch_git_branch,
            commands::tasks::list_task_snapshots,
            commands::tasks::list_tasks
        ])
        .run(tauri::generate_context!())
        .expect("failed to run AI Development Workspace");
}
