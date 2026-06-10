mod commands;
mod error;
mod models;
mod repository;

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            commands::app::app_health,
            commands::repository::get_file_diff,
            commands::repository::get_repository_status
        ])
        .run(tauri::generate_context!())
        .expect("failed to run AI Development Workspace");
}
