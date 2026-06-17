use crate::commit::provider::{CommitProvider, EnvironmentCommitProvider};
use crate::commit::rules::build_rule_commit_suggestion;
use crate::error::AppError;
use crate::models::{CommitSuggestion, GenerateCommitSuggestionInput, RepositoryStatus};
use crate::repository;

pub fn generate_commit_suggestion(
    input: GenerateCommitSuggestionInput,
) -> Result<CommitSuggestion, AppError> {
    let provider = EnvironmentCommitProvider::from_env();
    generate_commit_suggestion_with_provider(input, &provider)
}

fn generate_commit_suggestion_with_provider(
    input: GenerateCommitSuggestionInput,
    provider: &impl CommitProvider,
) -> Result<CommitSuggestion, AppError> {
    if input.repository_path.trim().is_empty() {
        return Err(AppError::validation(
            "Repository path is required",
            "generate_commit_suggestion received an empty repository path",
        ));
    }

    let status = repository::status::get_repository_status(input.repository_path)?;
    Ok(suggest_for_status(&status, provider))
}

fn suggest_for_status(
    status: &RepositoryStatus,
    provider: &impl CommitProvider,
) -> CommitSuggestion {
    match provider.suggest(status) {
        Ok(result) => result,
        Err(error) => {
            let mut warnings = status.warnings.clone();
            warnings.push(error.warning());
            build_rule_commit_suggestion(status, warnings)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::commit::provider::CommitProviderError;
    use crate::models::{FileChange, FileChangeStatus};

    struct MockProvider {
        result: Result<CommitSuggestion, CommitProviderError>,
    }

    impl CommitProvider for MockProvider {
        fn suggest(
            &self,
            _status: &RepositoryStatus,
        ) -> Result<CommitSuggestion, CommitProviderError> {
            self.result.clone()
        }
    }

    #[test]
    fn returns_provider_suggestion_when_available() {
        let provider = MockProvider {
            result: Ok(CommitSuggestion {
                commit_type: "feat".to_string(),
                message: "feat: ai message".to_string(),
                body: None,
                split_suggestions: vec!["AI split".to_string()],
                confidence: 0.9,
                warnings: vec![],
            }),
        };

        let result = suggest_for_status(&sample_status(), &provider);

        assert_eq!("feat: ai message", result.message);
    }

    #[test]
    fn falls_back_when_provider_fails() {
        let provider = MockProvider {
            result: Err(CommitProviderError::Failed("mock failure".to_string())),
        };

        let result = suggest_for_status(&sample_status(), &provider);

        assert!(result.message.contains("workspace changes"));
        assert!(result
            .warnings
            .iter()
            .any(|warning| warning.contains("mock failure")));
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
                additions: 1,
                deletions: 0,
            }],
            warnings: vec![],
        }
    }
}
