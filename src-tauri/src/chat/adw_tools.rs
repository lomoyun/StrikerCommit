#![allow(dead_code)]

use std::path::{Path, PathBuf};

use crate::chat::adw_tool_handlers;
use crate::chat::tools::{
    ToolCall, ToolDefinition, ToolExecutionResult, ToolOutputBudget, ToolRegistry,
};
use crate::error::AppError;

pub const GET_REPOSITORY_STATUS: &str = "get_repository_status";
pub const GET_FILE_DIFF: &str = "get_file_diff";
pub const GET_REVIEW_SESSION: &str = "get_review_session";
pub const GET_TURN_DETAIL: &str = "get_turn_detail";
pub const BUILD_CONTEXT_PACK: &str = "build_context_pack";

pub(crate) const STANDARD_OUTPUT_CHARS: usize = 8_000;
pub(crate) const CONTEXT_PACK_OUTPUT_CHARS: usize = 12_000;

#[derive(Debug, Clone)]
pub struct ToolScope {
    repository_path: Option<PathBuf>,
    database_path: PathBuf,
    review_session_id: Option<String>,
    turn_id: Option<String>,
}

impl ToolScope {
    pub fn new(
        repository_path: Option<PathBuf>,
        database_path: PathBuf,
        review_session_id: Option<String>,
        turn_id: Option<String>,
    ) -> Result<Self, AppError> {
        let repository_path = repository_path
            .map(|path| canonical_repository(&path))
            .transpose()?;
        if turn_id.is_some() && review_session_id.is_none() {
            return Err(AppError::validation(
                "A turn scope requires a review session",
                "turn_id was provided without review_session_id",
            ));
        }
        Ok(Self {
            repository_path,
            database_path,
            review_session_id,
            turn_id,
        })
    }

    pub(crate) fn repository_path(&self) -> Result<&Path, AppError> {
        self.repository_path.as_deref().ok_or_else(|| {
            AppError::validation(
                "This tool requires a selected repository",
                "missing repository scope",
            )
        })
    }

    pub(crate) fn database_path(&self) -> &Path {
        &self.database_path
    }

    pub(crate) fn review_session_id(&self) -> Result<&str, AppError> {
        self.review_session_id.as_deref().ok_or_else(|| {
            AppError::validation(
                "This tool requires a selected review session",
                "missing review session scope",
            )
        })
    }

    pub(crate) fn turn_id(&self) -> Result<&str, AppError> {
        self.turn_id.as_deref().ok_or_else(|| {
            AppError::validation("This tool requires a selected turn", "missing turn scope")
        })
    }
}

pub struct AdwToolRegistry {
    scope: ToolScope,
}

impl AdwToolRegistry {
    pub fn new(scope: ToolScope) -> Self {
        Self { scope }
    }
}

impl ToolRegistry for AdwToolRegistry {
    fn list_definitions(&self) -> Vec<ToolDefinition> {
        let mut definitions = Vec::new();
        if self.scope.repository_path.is_some() {
            definitions.push(repository_status_definition());
            definitions.push(file_diff_definition());
            definitions.push(context_pack_definition());
        }
        if self.scope.repository_path.is_some() && self.scope.review_session_id.is_some() {
            definitions.push(review_session_definition());
        }
        if self.scope.repository_path.is_some() && self.scope.turn_id.is_some() {
            definitions.push(turn_detail_definition());
        }
        definitions
    }

    fn execute(&self, call: &ToolCall) -> ToolExecutionResult {
        match call.name.as_str() {
            GET_REPOSITORY_STATUS => adw_tool_handlers::repository_status(call, &self.scope),
            GET_FILE_DIFF => adw_tool_handlers::file_diff(call, &self.scope),
            GET_REVIEW_SESSION => adw_tool_handlers::review_session(call, &self.scope),
            GET_TURN_DETAIL => adw_tool_handlers::turn_detail(call, &self.scope),
            BUILD_CONTEXT_PACK => adw_tool_handlers::context_pack(call, &self.scope),
            _ => ToolExecutionResult::error(&call.id, &call.name, "unsupported ADW tool"),
        }
    }
}

fn canonical_repository(path: &Path) -> Result<PathBuf, AppError> {
    std::fs::canonicalize(path).map_err(|error| {
        AppError::invalid_repository(
            "The selected repository path is unavailable",
            error.to_string(),
        )
    })
}

fn repository_status_definition() -> ToolDefinition {
    definition(
        GET_REPOSITORY_STATUS,
        "Read the selected repository branch and working-tree status.",
        r#"{"type":"object","additionalProperties":false}"#,
        STANDARD_OUTPUT_CHARS,
    )
}

fn file_diff_definition() -> ToolDefinition {
    definition(
        GET_FILE_DIFF,
        "Read the working-tree diff for one repository-relative file.",
        r#"{"type":"object","required":["filePath"],"properties":{"filePath":{"type":"string"}},"additionalProperties":false}"#,
        STANDARD_OUTPUT_CHARS,
    )
}

fn review_session_definition() -> ToolDefinition {
    definition(
        GET_REVIEW_SESSION,
        "Read the review session selected by the application.",
        r#"{"type":"object","additionalProperties":false}"#,
        STANDARD_OUTPUT_CHARS,
    )
}

fn turn_detail_definition() -> ToolDefinition {
    definition(
        GET_TURN_DETAIL,
        "Read the selected turn from the selected review session.",
        r#"{"type":"object","additionalProperties":false}"#,
        STANDARD_OUTPUT_CHARS,
    )
}

fn context_pack_definition() -> ToolDefinition {
    definition(
        BUILD_CONTEXT_PACK,
        "Build bounded repository and review evidence for the current request.",
        r#"{"type":"object","properties":{"filePaths":{"type":"array"}},"additionalProperties":false}"#,
        CONTEXT_PACK_OUTPUT_CHARS,
    )
}

fn definition(name: &str, description: &str, schema: &str, max_chars: usize) -> ToolDefinition {
    let mut definition = ToolDefinition::read_only(name, description, schema);
    definition.output_budget = ToolOutputBudget { max_chars };
    definition
}
