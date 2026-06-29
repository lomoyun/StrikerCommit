// OpenAI-compatible streaming provider (PR4).
//
// Split out of `provider.rs` so the main file stays under the 300-line
// backend limit. This module owns the `async-openai` integration: env
// config, request mapping, SSE consumption, cancellation, and error
// mapping. Nothing here crosses the IPC boundary — all events flow back
// through `ChatStreamEvent` on a `futures::mpsc` channel.

use async_openai::config::OpenAIConfig;
use async_openai::types::chat::{
    ChatCompletionRequestAssistantMessage, ChatCompletionRequestMessage,
    ChatCompletionRequestSystemMessage, ChatCompletionRequestUserMessage,
    CreateChatCompletionRequestArgs,
};
use async_openai::Client;
use futures::channel::mpsc;
use futures::sink::SinkExt;
use futures::stream::StreamExt;
use tokio_util::sync::CancellationToken;

use crate::chat::types::{ChatRequest, ChatStreamEvent, LlmError, Message};

const OPENAI_CHANNEL_CAPACITY: usize = 32;
const DEFAULT_OPENAI_BASE_URL: &str = "https://api.openai.com/v1";
const DEFAULT_OPENAI_MODEL: &str = "gpt-4o-mini";

/// Real LLM streamer backed by `async-openai`. Works with OpenAI-compatible
/// endpoints configured via env:
/// - `ADW_LLM_API_KEY`: required; missing key selects `MockStreamer` instead.
/// - `ADW_LLM_BASE_URL`: optional; defaults to OpenAI's v1 API base.
/// - `ADW_LLM_MODEL`: optional default model when `ChatRequest.model` is empty.
pub struct OpenAiStreamer {
    client: Client<OpenAIConfig>,
    model: String,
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

    pub(crate) fn build_stream(
        &self,
        req: ChatRequest,
        cancel: CancellationToken,
    ) -> Result<futures::stream::BoxStream<'static, ChatStreamEvent>, LlmError> {
        let request = build_openai_request(req, &self.model)?;
        let client = self.client.clone();
        let (tx, rx) = mpsc::channel::<ChatStreamEvent>(OPENAI_CHANNEL_CAPACITY);
        tokio::spawn(async move {
            produce_openai_stream(client, request, tx, cancel).await;
        });
        Ok(rx.boxed())
    }
}

impl crate::chat::provider::LlmStreamer for OpenAiStreamer {
    fn stream(
        &self,
        req: ChatRequest,
        cancel: CancellationToken,
    ) -> Result<futures::stream::BoxStream<'static, ChatStreamEvent>, LlmError> {
        self.build_stream(req, cancel)
    }
}

async fn produce_openai_stream(
    client: Client<OpenAIConfig>,
    request: async_openai::types::chat::CreateChatCompletionRequest,
    mut tx: mpsc::Sender<ChatStreamEvent>,
    cancel: CancellationToken,
) {
    let mut stream = match client.chat().create_stream(request).await {
        Ok(stream) => stream,
        Err(error) => {
            let _ = tx.send(map_openai_error(error).to_event()).await;
            return;
        }
    };

    let mut full_text = String::new();
    loop {
        tokio::select! {
            _ = cancel.cancelled() => {
                let _ = tx.send(ChatStreamEvent::Canceled).await;
                return;
            }
            item = stream.next() => {
                if !handle_openai_chunk(item, &mut tx, &mut full_text).await {
                    return;
                }
            }
        }
    }
}

async fn handle_openai_chunk(
    item: Option<Result<async_openai::types::chat::CreateChatCompletionStreamResponse, async_openai::error::OpenAIError>>,
    tx: &mut mpsc::Sender<ChatStreamEvent>,
    full_text: &mut String,
) -> bool {
    let Some(chunk) = item else {
        let _ = tx.send(ChatStreamEvent::Done { full_text: full_text.clone() }).await;
        return false;
    };
    match chunk {
        Ok(response) => send_openai_response(response, tx, full_text).await,
        Err(error) => {
            let _ = tx.send(map_openai_error(error).to_event()).await;
            false
        }
    }
}

async fn send_openai_response(
    response: async_openai::types::chat::CreateChatCompletionStreamResponse,
    tx: &mut mpsc::Sender<ChatStreamEvent>,
    full_text: &mut String,
) -> bool {
    for choice in response.choices {
        if let Some(text) = choice.delta.content {
            full_text.push_str(&text);
            if tx.send(ChatStreamEvent::Delta { text }).await.is_err() {
                return false;
            }
        }
    }
    if let Some(usage) = response.usage {
        let event = ChatStreamEvent::Usage {
            input_tokens: usage.prompt_tokens,
            output_tokens: usage.completion_tokens,
        };
        return tx.send(event).await.is_ok();
    }
    true
}

fn build_openai_request(
    req: ChatRequest,
    default_model: &str,
) -> Result<async_openai::types::chat::CreateChatCompletionRequest, LlmError> {
    let model = req.model.unwrap_or_else(|| default_model.to_string());
    CreateChatCompletionRequestArgs::default()
        .model(model)
        .messages(to_openai_messages(req.messages)?)
        .build()
        .map_err(|error| LlmError::Failed(format!("invalid chat request: {error}")))
}

fn to_openai_messages(messages: Vec<Message>) -> Result<Vec<ChatCompletionRequestMessage>, LlmError> {
    messages
        .into_iter()
        .map(to_openai_message)
        .collect::<Result<Vec<_>, _>>()
}

fn to_openai_message(message: Message) -> Result<ChatCompletionRequestMessage, LlmError> {
    match message.role.as_str() {
        "system" => Ok(ChatCompletionRequestMessage::System(system_message(message.content))),
        "assistant" => Ok(ChatCompletionRequestMessage::Assistant(assistant_message(message.content))),
        "user" => Ok(ChatCompletionRequestMessage::User(user_message(message.content))),
        role => Err(LlmError::Failed(format!("unsupported chat role: {role}"))),
    }
}

fn system_message(content: String) -> ChatCompletionRequestSystemMessage {
    ChatCompletionRequestSystemMessage {
        content: content.into(),
        ..Default::default()
    }
}

fn assistant_message(content: String) -> ChatCompletionRequestAssistantMessage {
    ChatCompletionRequestAssistantMessage {
        content: Some(content.into()),
        ..Default::default()
    }
}

fn user_message(content: String) -> ChatCompletionRequestUserMessage {
    ChatCompletionRequestUserMessage {
        content: content.into(),
        ..Default::default()
    }
}

fn map_openai_error(error: async_openai::error::OpenAIError) -> LlmError {
    match error {
        async_openai::error::OpenAIError::Reqwest(err) if err.is_timeout() => {
            LlmError::Timeout("AI provider request timed out".to_string())
        }
        async_openai::error::OpenAIError::ApiError(err) => LlmError::Failed(err.to_string()),
        async_openai::error::OpenAIError::InvalidArgument(msg) => LlmError::Failed(msg),
        other => LlmError::Failed(format!("AI provider stream failed: {other}")),
    }
}

fn env_or_default(key: &str, default: &str) -> String {
    std::env::var(key).unwrap_or_else(|_| default.to_string())
}
