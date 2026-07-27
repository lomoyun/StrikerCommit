// OpenAI-compatible provider configuration shared by request and model-stream
// adapter modules.

use async_openai::config::OpenAIConfig;
use async_openai::Client;

use crate::chat::types::LlmError;

pub(crate) const OPENAI_CHANNEL_CAPACITY: usize = 32;
const DEFAULT_OPENAI_BASE_URL: &str = "https://api.openai.com/v1";
const DEFAULT_OPENAI_MODEL: &str = "gpt-4o-mini";

pub struct OpenAiStreamer {
    pub(crate) client: Client<OpenAIConfig>,
    pub(crate) model: String,
}

impl OpenAiStreamer {
    pub fn from_env() -> Option<Self> {
        let key = std::env::var("ADW_LLM_API_KEY").ok()?;
        let base_url = env_or_default("ADW_LLM_BASE_URL", DEFAULT_OPENAI_BASE_URL);
        let model = env_or_default("ADW_LLM_MODEL", DEFAULT_OPENAI_MODEL);
        Some(Self::new(key, base_url, model))
    }

    fn new(key: String, base_url: String, model: String) -> Self {
        let config = OpenAIConfig::new()
            .with_api_key(key)
            .with_api_base(base_url);
        Self {
            client: Client::with_config(config),
            model,
        }
    }
}

pub(crate) fn map_openai_error(error: async_openai::error::OpenAIError) -> LlmError {
    match error {
        async_openai::error::OpenAIError::Reqwest(error) if error.is_timeout() => {
            LlmError::Timeout("AI provider request timed out".to_string())
        }
        async_openai::error::OpenAIError::ApiError(error) => LlmError::Failed(error.to_string()),
        async_openai::error::OpenAIError::InvalidArgument(message) => LlmError::Failed(message),
        other => LlmError::Failed(format!("AI provider stream failed: {other}")),
    }
}

fn env_or_default(key: &str, default: &str) -> String {
    std::env::var(key).unwrap_or_else(|_| default.to_string())
}
