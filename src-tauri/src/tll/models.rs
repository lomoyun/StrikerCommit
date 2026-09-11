use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Debug, Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Operation {
    Project, List, Show, Create, Update, Expand, Start, Checkpoint, Trace, Context,
    ReadContextFile, InstallPreview, InstallApply, MigrationPreview, MigrationApply,
    RenamePreview, RenameApply, Transaction, Recover, Native,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Request {
    pub repository_path: String,
    pub operation: Operation,
    #[serde(default)]
    pub input: Value,
    #[serde(default)]
    pub read_only: bool,
}

#[derive(Debug, Deserialize, Serialize, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum LinkKind { ReviewSession, Conversation }

#[derive(Debug, Deserialize, Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct TaskLink {
    pub id: String,
    pub repository_path: String,
    pub task_id: String,
    pub kind: LinkKind,
    pub target_id: String,
    pub turn_id: Option<String>,
    pub file_path: Option<String>,
    pub task_revision: String,
    pub reason: String,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LinkInput {
    pub repository_path: String,
    pub task_id: String,
    pub kind: LinkKind,
    pub target_id: String,
    pub turn_id: Option<String>,
    pub file_path: Option<String>,
    pub task_revision: String,
    pub reason: String,
}
