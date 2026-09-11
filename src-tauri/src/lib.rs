mod agent;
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
mod tll;
mod dsh;
mod turn_analysis;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(chat::commands::new_registry())
        .manage(Arc::new(agent::runtime::AgentWorkspaceRuntime::new()))
        .manage(Arc::new(dsh::runtime::DshRuntime::default()))
        .invoke_handler(tauri::generate_handler![
            dsh::commands::dsh_request,
            dsh::commands::create_dsh_conversation,
            dsh::commands::open_dsh_conversation,
            dsh::commands::change_dsh_conversation,
            dsh::commands::start_dsh_run,
            tll::commands::tll_request,
            tll::commands::list_tll_links,
            tll::commands::save_tll_link,
            tll::commands::remove_tll_link,
            agent::commands::cancel_agent_run,
            agent::commands::clone_agent_conversation,
            agent::commands::create_agent_conversation,
            agent::commands::create_agent_template,
            agent::commands::delete_agent_template,
            agent::commands::get_agent_conversation,
            agent::commands::list_agent_conversations,
            agent::commands::list_agent_runs,
            agent::commands::list_agent_templates,
            agent::commands::list_project_agents,
            agent::commands::remove_project_agent,
            agent::commands::start_agent_process,
            agent::commands::start_agent_run,
            agent::commands::stop_agent_process,
            agent::commands::update_agent_template,
            agent::commands::update_agent_conversation_status,
            agent::commands::upsert_project_agent,
            agent::handoff_commands::adopt_agent_handoff,
            agent::handoff_commands::confirm_agent_handoff,
            agent::handoff_commands::list_agent_handoffs,
            agent::handoff_commands::propose_agent_handoff,
            agent::handoff_commands::update_agent_handoff,
            chat::commands::cancel_chat,
            chat::commands::start_chat,
            chat::commands::list_chat_sessions,
            chat::commands::get_chat_session,
            commands::app::app_health,
            commands::branch_cycle_workspace::load_branch_cycle_workspace,
            commands::branch_cycle_workspace::save_branch_cycle_workspace,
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
            commands::repository::get_git_branch_cycle,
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
use std::sync::Arc;
