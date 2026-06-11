mod commands;
mod cleanup;
mod commit;
mod error;
mod models;
mod repository;
mod storage;
mod summary;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commands::app::app_health,
            commands::cleanup::analyze_cleanup,
            commands::commit::generate_commit_suggestion,
            commands::tasks::archive_task,
            commands::tasks::create_task,
            commands::tasks::create_task_snapshot,
            commands::summary::generate_summary,
            commands::repository::get_file_diff,
            commands::repository::get_repository_status,
            commands::tasks::list_task_snapshots,
            commands::tasks::list_tasks
        ])
        .run(tauri::generate_context!())
        .expect("failed to run AI Development Workspace");
}
