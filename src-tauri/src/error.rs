use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppError {
    pub code: String,
    pub message: String,
    pub recoverable: bool,
    pub details: Option<String>,
}

impl AppError {
    pub fn invalid_repository(message: impl Into<String>, details: impl Into<String>) -> Self {
        Self::new("InvalidRepository", message, true, Some(details.into()))
    }

    pub fn repository_access(message: impl Into<String>, details: impl Into<String>) -> Self {
        Self::new("RepositoryAccess", message, true, Some(details.into()))
    }

    pub fn storage(message: impl Into<String>, details: impl Into<String>) -> Self {
        Self::new("Storage", message, true, Some(details.into()))
    }

    pub fn validation(message: impl Into<String>, details: impl Into<String>) -> Self {
        Self::new("Validation", message, true, Some(details.into()))
    }

    pub fn agent_protocol(message: impl Into<String>, details: impl Into<String>) -> Self {
        Self::new("AgentProtocol", message, true, Some(details.into()))
    }

    pub fn agent_process(message: impl Into<String>, details: impl Into<String>) -> Self {
        Self::new("AgentProcess", message, true, Some(details.into()))
    }

    fn new(
        code: &str,
        message: impl Into<String>,
        recoverable: bool,
        details: Option<String>,
    ) -> Self {
        Self {
            code: code.to_string(),
            message: message.into(),
            recoverable,
            details,
        }
    }
}
