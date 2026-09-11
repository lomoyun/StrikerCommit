use std::{collections::HashMap, path::Path, process::Stdio, sync::{Arc, Mutex, atomic::{AtomicBool, Ordering}}, time::Duration};
use serde_json::{json, Value};
use tokio::{io::{AsyncBufReadExt, AsyncReadExt, AsyncWriteExt, BufReader}, process::{Child, ChildStdin, Command}, sync::{mpsc, oneshot, Mutex as AsyncMutex}};
use crate::error::AppError;
use super::failure;

type Pending = Arc<Mutex<HashMap<String, mpsc::Sender<Value>>>>;
pub struct Client {
    input: AsyncMutex<ChildStdin>,
    child: Mutex<Child>,
    pending: Pending,
    pub alive: Arc<AtomicBool>,
}
impl Drop for Client { fn drop(&mut self) { if let Ok(mut child) = self.child.lock() { let _ = child.start_kill(); } } }

impl Client {
    pub async fn start(node: &Path, entry: &Path, home: &Path) -> Result<Arc<Self>, AppError> {
        std::fs::create_dir_all(home).map_err(io_error)?;
        let mut command = Command::new(portable(node));
        command.arg(portable(entry)).arg(portable(home)).current_dir(portable(home))
            .env_clear().stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).kill_on_drop(true);
        for key in ["SystemRoot", "WINDIR", "TEMP", "TMP", "PATH", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA"] {
            if let Some(value) = std::env::var_os(key) { command.env(key, value); }
        }
        #[cfg(windows)] command.creation_flags(0x08000000);
        let mut child = command.spawn().map_err(io_error)?;
        let input = child.stdin.take().ok_or_else(closed)?;
        let output = child.stdout.take().ok_or_else(closed)?;
        let mut errors = child.stderr.take().ok_or_else(closed)?;
        let pending: Pending = Arc::new(Mutex::new(HashMap::new()));
        let alive = Arc::new(AtomicBool::new(true));
        let client = Arc::new(Self { input: AsyncMutex::new(input), child: Mutex::new(child), pending: pending.clone(), alive: alive.clone() });
        let (ready_tx, ready_rx) = oneshot::channel();
        tokio::spawn(async move {
            let mut ready = Some(ready_tx); let mut reader = BufReader::new(output);
            while let Ok(Some(value)) = read_message(&mut reader).await {
                if value["ready"] == true { if let Some(tx) = ready.take() { let _ = tx.send(Ok(())); } continue; }
                if let Some(id) = value["id"].as_str().map(str::to_owned) {
                    let tx = pending.lock().ok().and_then(|map| map.get(&id).cloned());
                    if let Some(tx) = tx { let terminal = value.get("event").is_none(); let _ = tx.send(value).await;
                        if terminal { if let Ok(mut map) = pending.lock() { map.remove(&id); } }
                    }
                } else if let Some(tx) = ready.take() { let _ = tx.send(Err(failure("DSH_BOOT", "DSH 运行时启动失败或数据目录正在使用"))); }
            }
            alive.store(false, Ordering::SeqCst);
            if let Ok(mut map) = pending.lock() { map.clear(); }
        });
        // Drain diagnostics without retaining provider data or credentials.
        tokio::spawn(async move { let mut bytes = [0u8; 4096]; while errors.read(&mut bytes).await.unwrap_or(0) > 0 {} });
        tokio::time::timeout(Duration::from_secs(30), ready_rx).await.map_err(|_| failure("DSH_BOOT_TIMEOUT", "DSH 启动超时"))?
            .map_err(|_| closed())??;
        Ok(client)
    }
    pub async fn begin(&self, id: &str, operation: &str, input: Value) -> Result<mpsc::Receiver<Value>, AppError> {
        let (tx, rx) = mpsc::channel(64);
        { let mut pending = self.pending.lock().map_err(|_| closed())?;
            if pending.contains_key(id) { return Err(failure("DSH_DUPLICATE", "请求已经在执行")); }
            pending.insert(id.into(), tx);
        }
        if let Err(error) = self.send(id, operation, input).await { self.forget(id); return Err(error); }
        Ok(rx)
    }
    pub async fn send(&self, id: &str, operation: &str, input: Value) -> Result<(), AppError> {
        if !self.alive.load(Ordering::SeqCst) { return Err(closed()); }
        let mut bytes = serde_json::to_vec(&json!({"version":1,"id":id,"operation":operation,"input":input})).map_err(|_| closed())?;
        if bytes.len() > 1024 * 1024 { return Err(failure("DSH_LIMIT", "DSH 请求超过大小限制")); }
        bytes.push(b'\n'); self.input.lock().await.write_all(&bytes).await.map_err(io_error)
    }
    pub async fn request(&self, operation: &str, input: Value) -> Result<Value, AppError> {
        let id = crate::storage::task_store::unique_id("dsh-request");
        let mut receiver = self.begin(&id, operation, input).await?;
        let result = tokio::time::timeout(Duration::from_secs(30), receiver.recv()).await;
        self.forget(&id);
        decode(result.map_err(|_| failure("DSH_TIMEOUT", "操作超时；请刷新确认结果后再重试"))?.ok_or_else(closed)?)
    }
    pub fn forget(&self, id: &str) { if let Ok(mut pending) = self.pending.lock() { pending.remove(id); } }
    pub fn stop(&self) {
        self.alive.store(false, Ordering::SeqCst);
        if let Ok(mut child) = self.child.lock() { let _ = child.start_kill(); }
        if let Ok(mut pending) = self.pending.lock() { pending.clear(); }
    }
    pub async fn wait_stopped(&self) {
        self.stop();
        for _ in 0..40 {
            let exited = self.child.lock().ok().and_then(|mut child| child.try_wait().ok()).flatten().is_some();
            if exited { return; }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
    }
}
pub fn decode(value: Value) -> Result<Value, AppError> {
    if let Some(error) = value.get("error") { return Err(failure(error["code"].as_str().unwrap_or("DSH_FAILED"), error["message"].as_str().unwrap_or("DSH 操作失败"))); }
    value.get("data").cloned().ok_or_else(|| failure("DSH_PROTOCOL", "DSH 返回格式无效"))
}
async fn read_message<R: tokio::io::AsyncBufRead + Unpin>(reader: &mut R) -> Result<Option<Value>, AppError> {
    let mut line = Vec::new();
    loop {
        let buffer = reader.fill_buf().await.map_err(io_error)?;
        if buffer.is_empty() { return Ok(None); }
        let end = buffer.iter().position(|b| *b == b'\n'); let count = end.map(|i| i + 1).unwrap_or(buffer.len());
        if line.len() + count > 4 * 1024 * 1024 { return Err(failure("DSH_LIMIT", "DSH 输出超过大小限制")); }
        line.extend_from_slice(&buffer[..count]); reader.consume(count);
        if end.is_some() { break; }
    }
    let value: Value = serde_json::from_slice(&line).map_err(|_| failure("DSH_PROTOCOL", "DSH 返回格式无效"))?;
    if value["version"] != 1 { return Err(failure("DSH_PROTOCOL", "DSH 协议版本不兼容")); } Ok(Some(value))
}
pub fn portable(path: &Path) -> String { let value = path.to_string_lossy(); if let Some(unc) = value.strip_prefix("\\\\?\\UNC\\") { return format!("\\\\{unc}"); } value.strip_prefix("\\\\?\\").unwrap_or(&value).into() }
fn io_error(error: std::io::Error) -> AppError { AppError::agent_process("DSH 进程通信失败", error.to_string()) }
fn closed() -> AppError { failure("DSH_CLOSED", "DSH 运行时已断开，请重新打开会话确认历史") }

#[cfg(test)]
mod protocol_tests {
    use super::*;
    #[tokio::test]
    async fn protocol_rejects_oversize_and_wrong_versions_before_dispatch() {
        let valid = b"{\"version\":1,\"id\":\"request\",\"data\":{}}\n";
        assert!(read_message(&mut &valid[..]).await.unwrap().is_some());
        let invalid = b"{\"version\":2}\n";
        assert_eq!(read_message(&mut &invalid[..]).await.unwrap_err().code,"DSH_PROTOCOL");
        let large = vec![b'x'; 4*1024*1024+1];
        assert_eq!(read_message(&mut &large[..]).await.unwrap_err().code,"DSH_LIMIT");
    }
}
