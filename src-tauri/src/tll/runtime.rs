use std::{path::{Path, PathBuf}, process::Stdio, time::Duration};
use serde_json::{json, Value};
use tokio::{io::{AsyncReadExt, AsyncWriteExt}, process::Command};
use crate::error::AppError;
use super::models::Request;

const MAX_INPUT: usize = 2 * 1024 * 1024;
const MAX_OUTPUT: u64 = 16 * 1024 * 1024;

pub fn repository(path: &str) -> Result<PathBuf, AppError> {
    let root = std::fs::canonicalize(path).map_err(|e| AppError::invalid_repository("Project folder is unavailable", e.to_string()))?;
    if !root.is_dir() { return Err(AppError::validation("Select a project folder", "not a directory")); }
    Ok(root)
}

pub fn runtime_directory(resource_dir: &Path) -> Result<PathBuf, AppError> {
    let packaged = resource_dir.join("tll");
    if packaged.join("bridge.cjs").is_file() { return Ok(packaged); }
    if cfg!(debug_assertions) {
        let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/tll");
        if dev.join("bridge.cjs").is_file() { return Ok(dev); }
    }
    Err(failure("TLL_RUNTIME_MISSING", "TLL runtime is missing. Rebuild the app with npm run build:tll."))
}

pub async fn call(directory: &Path, request: Request) -> Result<Value, AppError> {
    let directory = PathBuf::from(portable_root(directory));
    let root = repository(&request.repository_path)?;
    // Rust canonicalizes Windows paths to the verbatim namespace; Node's
    // realpath traversal expects the equivalent DOS/UNC representation.
    let node_root = portable_root(&root);
    let payload = serde_json::to_vec(&json!({"schemaVersion":1,"root":node_root,"operation":request.operation,
        "input": if request.input.is_null() { json!({}) } else { request.input }, "readOnly":request.read_only}))
        .map_err(|e| AppError::validation("Invalid TLL request", e.to_string()))?;
    if payload.len() > MAX_INPUT { return Err(failure("TLL_REQUEST_LIMIT", "Task request exceeds 2 MiB")); }
    let node = directory.join(if cfg!(windows) { "node.exe" } else { "node" });
    let mut command = Command::new(node);
    command.arg(directory.join("bridge.cjs")).current_dir(node_root).env_remove("NODE_OPTIONS").env_remove("NODE_PATH")
        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).kill_on_drop(true);
    #[cfg(windows)] command.creation_flags(0x08000000);
    let mut child = command.spawn().map_err(|e| AppError::repository_access("Unable to start TLL runtime", e.to_string()))?;
    let mut stdin = child.stdin.take().ok_or_else(|| failure("TLL_IO", "TLL input is unavailable"))?;
    let stdout = child.stdout.take().ok_or_else(|| failure("TLL_IO", "TLL output is unavailable"))?;
    let stderr = child.stderr.take().ok_or_else(|| failure("TLL_IO", "TLL diagnostics are unavailable"))?;
    let work = async {
        let write = async move { stdin.write_all(&payload).await?; drop(stdin); Ok::<_, std::io::Error>(()) };
        let read = async { let mut output = Vec::new(); stdout.take(MAX_OUTPUT + 1).read_to_end(&mut output).await?; Ok::<_, std::io::Error>(output) };
        let errors = async { let mut discarded = Vec::new(); stderr.take(65536).read_to_end(&mut discarded).await };
        let (_, output, _, status) = tokio::try_join!(write, read, errors, child.wait())?;
        Ok::<_, std::io::Error>((output, status.success()))
    };
    match tokio::time::timeout(Duration::from_secs(30), work).await {
        Ok(Ok((output, success))) => decode(&output, success),
        Ok(Err(e)) => Err(AppError::repository_access("TLL request failed", e.to_string())),
        Err(_) => { let _ = child.kill().await; Err(failure("TLL_TIMEOUT", "TLL operation timed out. Inspect transaction status before retrying a write.")) }
    }
}

fn portable_root(root: &Path) -> String {
    let value = root.to_string_lossy();
    if let Some(unc) = value.strip_prefix("\\\\?\\UNC\\") { return format!("\\\\{unc}"); }
    value.strip_prefix("\\\\?\\").unwrap_or(&value).to_owned()
}

fn decode(output: &[u8], success: bool) -> Result<Value, AppError> {
    if output.len() > MAX_OUTPUT as usize { return Err(failure("TLL_OUTPUT_LIMIT", "Task output is too large; narrow the selection")); }
    let response: Value = serde_json::from_slice(output).map_err(|_| failure("TLL_PROTOCOL", "TLL returned an invalid response"))?;
    if response["schemaVersion"] != 1 { return Err(failure("TLL_PROTOCOL", "Unsupported TLL response version")); }
    if let Some(error) = response.get("error") {
        return Err(failure(error["code"].as_str().unwrap_or("TLL_FAILED"), error["message"].as_str().unwrap_or("TLL operation failed")));
    }
    if !success { return Err(failure("TLL_FAILED", "TLL process exited unsuccessfully")); }
    response.get("data").cloned().ok_or_else(|| failure("TLL_PROTOCOL", "Missing TLL result"))
}

fn failure(code: &str, message: &str) -> AppError {
    AppError { code: code.into(), message: message.into(), recoverable: true, details: None }
}
