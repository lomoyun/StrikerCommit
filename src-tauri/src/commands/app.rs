use crate::models::AppHealth;

#[tauri::command]
pub fn app_health() -> AppHealth {
    AppHealth {
        app_name: "AI Development Workspace".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        runtime: "tauri".to_string(),
    }
}
