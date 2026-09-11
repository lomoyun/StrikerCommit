use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use tokio_util::sync::CancellationToken;

use crate::agent::process_supervisor::AgentProcessSupervisor;
use crate::error::AppError;
use crate::storage::agent_execution_store::mark_active_processes_interrupted;

pub struct AgentWorkspaceRuntime {
    pub supervisor: AgentProcessSupervisor,
    cancellations: Mutex<HashMap<String, CancellationToken>>,
    recovered: AtomicBool,
}

impl AgentWorkspaceRuntime {
    pub fn new() -> Self {
        Self {
            supervisor: AgentProcessSupervisor::new(),
            cancellations: Mutex::new(HashMap::new()),
            recovered: AtomicBool::new(false),
        }
    }

    pub fn recover_process_state(&self, database_path: &Path) -> Result<(), AppError> {
        if self
            .recovered
            .compare_exchange(false, true, Ordering::SeqCst, Ordering::SeqCst)
            .is_ok()
        {
            mark_active_processes_interrupted(database_path)?;
        }
        Ok(())
    }

    pub fn register_cancel(&self, run_id: &str, token: CancellationToken) -> Result<(), AppError> {
        self.cancellations
            .lock()
            .map_err(lock_error)?
            .insert(run_id.to_string(), token);
        Ok(())
    }

    pub fn cancel(&self, run_id: &str) -> Result<bool, AppError> {
        let map = self.cancellations.lock().map_err(lock_error)?;
        if let Some(token) = map.get(run_id) {
            token.cancel();
            return Ok(true);
        }
        Ok(false)
    }

    pub fn finish(&self, run_id: &str) {
        if let Ok(mut map) = self.cancellations.lock() {
            map.remove(run_id);
        }
    }
}

impl Default for AgentWorkspaceRuntime {
    fn default() -> Self {
        Self::new()
    }
}

fn lock_error<T>(error: std::sync::PoisonError<T>) -> AppError {
    AppError::agent_process("Agent runtime state is unavailable", error.to_string())
}
