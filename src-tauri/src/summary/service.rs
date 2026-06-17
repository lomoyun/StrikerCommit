use crate::error::AppError;
use crate::models::{GenerateSummaryInput, RepositoryStatus, SummaryResult};
use crate::repository;
use crate::summary::provider::{EnvironmentSummaryProvider, SummaryProvider};
use crate::summary::rules::build_rule_summary;

pub fn generate_summary(input: GenerateSummaryInput) -> Result<SummaryResult, AppError> {
    let provider = EnvironmentSummaryProvider::from_env();
    generate_summary_with_provider(input, &provider)
}

fn generate_summary_with_provider(
    input: GenerateSummaryInput,
    provider: &impl SummaryProvider,
) -> Result<SummaryResult, AppError> {
    if input.repository_path.trim().is_empty() {
        return Err(AppError::validation(
            "Repository path is required",
            "generate_summary received an empty repository path",
        ));
    }

    let status = repository::status::get_repository_status(input.repository_path)?;
    Ok(summarize_status(&status, provider))
}

fn summarize_status(status: &RepositoryStatus, provider: &impl SummaryProvider) -> SummaryResult {
    match provider.summarize(status) {
        Ok(result) => result,
        Err(error) => {
            let mut warnings = status.warnings.clone();
            warnings.push(error.warning());
            build_rule_summary(status, warnings)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{FileChange, FileChangeStatus, SummaryMode};
    use crate::summary::provider::ProviderError;

    struct MockProvider {
        result: Result<SummaryResult, ProviderError>,
    }

    impl SummaryProvider for MockProvider {
        fn summarize(&self, _status: &RepositoryStatus) -> Result<SummaryResult, ProviderError> {
            self.result.clone()
        }
    }

    #[test]
    fn returns_provider_summary_when_available() {
        let provider = MockProvider {
            result: Ok(SummaryResult {
                mode: SummaryMode::Ai,
                main_changes: vec!["AI summary".to_string()],
                possible_impact: vec!["AI impact".to_string()],
                suggested_verification: vec!["AI check".to_string()],
                warnings: vec![],
            }),
        };

        let result = summarize_status(&sample_status(), &provider);

        assert_eq!(SummaryMode::Ai, result.mode);
        assert_eq!("AI summary", result.main_changes[0]);
    }

    #[test]
    fn falls_back_when_provider_fails() {
        let provider = MockProvider {
            result: Err(ProviderError::Failed("mock failure".to_string())),
        };

        let result = summarize_status(&sample_status(), &provider);

        assert_eq!(SummaryMode::Rules, result.mode);
        assert!(result
            .warnings
            .iter()
            .any(|item| item.contains("mock failure")));
    }

    #[test]
    fn falls_back_when_provider_times_out() {
        let provider = MockProvider {
            result: Err(ProviderError::Timeout("mock timeout".to_string())),
        };

        let result = summarize_status(&sample_status(), &provider);

        assert_eq!(SummaryMode::Rules, result.mode);
        assert!(result
            .warnings
            .iter()
            .any(|item| item.contains("timed out")));
    }

    fn sample_status() -> RepositoryStatus {
        RepositoryStatus {
            path: "repo".to_string(),
            branch: "main".to_string(),
            head: "abc123".to_string(),
            is_dirty: true,
            scan_started_at: "1".to_string(),
            scan_duration_ms: 2,
            changes: vec![FileChange {
                path: "src/app/App.tsx".to_string(),
                status: FileChangeStatus::Modified,
                is_binary: false,
                additions: 10,
                deletions: 2,
            }],
            warnings: vec![],
        }
    }
}
