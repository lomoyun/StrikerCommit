use std::{path::{Path, PathBuf}, sync::{Arc, atomic::Ordering}};
use tokio::sync::Mutex;
use tauri::Manager;
use crate::error::AppError;
use super::{client::Client, failure};

#[derive(Default)]
pub struct DshRuntime { client: Mutex<Option<Arc<Client>>> }
impl DshRuntime {
    pub async fn get(&self, app: &tauri::AppHandle) -> Result<Arc<Client>, AppError> {
        let resources = app.path().resource_dir().map_err(|_| failure("DSH_PATH", "运行资源目录不可用"))?;
        let home = app.path().app_data_dir().map_err(|_| failure("DSH_PATH", "应用数据目录不可用"))?.join("dsh");
        self.connect(&resources, &home).await
    }
    pub async fn connect(&self, resources: &Path, home: &Path) -> Result<Arc<Client>, AppError> {
        let mut guard = self.client.lock().await;
        if let Some(client) = guard.as_ref() { if client.alive.load(Ordering::SeqCst) { return Ok(client.clone()); } client.wait_stopped().await; }
        let (node, entry) = files(resources)?;
        let client = Client::start(&node, &entry, home).await?; *guard = Some(client.clone()); Ok(client)
    }
}
fn files(resources: &Path) -> Result<(PathBuf, PathBuf), AppError> {
    let node_name = if cfg!(windows) { "node.exe" } else { "node" };
    let node = resources.join("tll").join(node_name); let entry = resources.join("dsh/main.mjs");
    if node.is_file() && entry.is_file() { return Ok((node, entry)); }
    if cfg!(debug_assertions) {
        let base = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        let node = base.join("resources/tll").join(node_name); let entry = base.join("../runtime/dsh/main.mjs");
        if node.is_file() && entry.is_file() { return Ok((node, entry)); }
    }
    Err(failure("DSH_MISSING", "DSH 运行资源缺失，请运行 npm run build:dsh 后重新构建应用"))
}
