use crate::models::{RepositoryStatus, SummaryMode, SummaryResult};

pub trait SummaryProvider {
    fn summarize(&self, status: &RepositoryStatus) -> Result<SummaryResult, ProviderError>;
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ProviderError {
    Unavailable(String),
    Failed(String),
    Timeout(String),
}

impl ProviderError {
    pub fn warning(&self) -> String {
        match self {
            ProviderError::Unavailable(message) => format!("AI provider unavailable: {message}"),
            ProviderError::Failed(message) => format!("AI provider failed: {message}"),
            ProviderError::Timeout(message) => format!("AI provider timed out: {message}"),
        }
    }
}

pub struct EnvironmentSummaryProvider {
    provider_name: Option<String>,
}

impl EnvironmentSummaryProvider {
    pub fn from_env() -> Self {
        Self {
            provider_name: std::env::var("ADW_SUMMARY_PROVIDER").ok(),
        }
    }
}

impl SummaryProvider for EnvironmentSummaryProvider {
    fn summarize(&self, _status: &RepositoryStatus) -> Result<SummaryResult, ProviderError> {
        match self.provider_name.as_deref() {
            Some("mock-success") => Ok(SummaryResult {
                mode: SummaryMode::Ai,
                main_changes: vec!["Mock AI summary generated from configured provider".to_string()],
                possible_impact: vec![
                    "Mock provider does not inspect repository contents".to_string()
                ],
                suggested_verification: vec![
                    "Use rules mode or install a real provider adapter".to_string()
                ],
                warnings: vec![
                    "ADW_SUMMARY_PROVIDER=mock-success is for local validation only".to_string(),
                ],
            }),
            Some("mock-fail") => Err(ProviderError::Failed(
                "mock provider failure requested by configuration".to_string(),
            )),
            Some("mock-timeout") => Err(ProviderError::Timeout(
                "mock provider timeout requested by configuration".to_string(),
            )),
            Some(name) => Err(ProviderError::Unavailable(format!(
                "{name} is configured but no adapter is installed"
            ))),
            None => Err(ProviderError::Unavailable(
                "set ADW_SUMMARY_PROVIDER to enable an adapter".to_string(),
            )),
        }
    }
}
