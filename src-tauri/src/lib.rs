mod commands;
mod models;

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![commands::app::app_health])
        .run(tauri::generate_context!())
        .expect("failed to run AI Development Workspace");
}
