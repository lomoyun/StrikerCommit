// Provider-neutral streaming model boundary, local Mock implementation, and
// environment-based provider selection.

use std::time::Duration;

use futures::channel::mpsc;
use futures::sink::SinkExt;
use futures::stream::{BoxStream, StreamExt};
use tokio::time::sleep;
use tokio_util::sync::CancellationToken;

use crate::chat::model::{AgentRequest, AgentRole, ProviderCapabilities};
use crate::chat::model_event::{ModelEvent, TokenUsage};
use crate::chat::tools::ToolDefinition;
use crate::chat::types::LlmError;

const MOCK_CHANNEL_CAPACITY: usize = 8;

/// Provider adapters compile `AgentRequest` and normalize their wire events.
/// Agent loop control and tool execution remain in `loop_service`.
pub trait ModelProvider: Send + Sync {
    fn capabilities(&self) -> ProviderCapabilities;

    fn stream_step(
        &self,
        request: AgentRequest,
        tools: Vec<ToolDefinition>,
        cancel: CancellationToken,
    ) -> Result<BoxStream<'static, ModelEvent>, LlmError>;
}

/// Deterministic local-first provider used when no API key is configured.
pub struct MockStreamer;

impl MockStreamer {
    pub(crate) const DELTAS: &'static [&'static str] = &["Hello", " from ", "ADW agent."];
    const STEP_DELAY: Duration = Duration::from_millis(10);

    fn build_model_stream(
        request: AgentRequest,
        cancel: CancellationToken,
    ) -> BoxStream<'static, ModelEvent> {
        let (tx, rx) = mpsc::channel(MOCK_CHANNEL_CAPACITY);
        tokio::spawn(Self::produce_model_events(request, tx, cancel));
        rx.boxed()
    }

    async fn produce_model_events(
        request: AgentRequest,
        mut tx: mpsc::Sender<ModelEvent>,
        cancel: CancellationToken,
    ) {
        if !request
            .messages
            .iter()
            .any(|message| message.role == AgentRole::User)
        {
            let _ = tx.send(ModelEvent::Done).await;
            return;
        }
        let output_tokens = Self::DELTAS.iter().map(|delta| delta.len() as u32).sum();
        for text in Self::DELTAS {
            if !Self::await_step(&cancel).await {
                let _ = tx.send(ModelEvent::Canceled).await;
                return;
            }
            if tx
                .send(ModelEvent::Delta {
                    text: (*text).to_string(),
                })
                .await
                .is_err()
            {
                return;
            }
        }
        let _ = tx
            .send(ModelEvent::Usage(TokenUsage {
                input_tokens: request.messages.len() as u32,
                output_tokens,
            }))
            .await;
        let _ = tx.send(ModelEvent::Done).await;
    }

    async fn await_step(cancel: &CancellationToken) -> bool {
        tokio::select! {
            _ = cancel.cancelled() => false,
            _ = sleep(Self::STEP_DELAY) => true,
        }
    }
}

impl ModelProvider for MockStreamer {
    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities::text_with_context()
    }

    fn stream_step(
        &self,
        request: AgentRequest,
        _tools: Vec<ToolDefinition>,
        cancel: CancellationToken,
    ) -> Result<BoxStream<'static, ModelEvent>, LlmError> {
        Ok(Self::build_model_stream(request, cancel))
    }
}

/// Select OpenAI-compatible mode when configured, otherwise deterministic Mock.
pub fn select_model_provider() -> Box<dyn ModelProvider> {
    if let Some(provider) = crate::chat::openai::OpenAiStreamer::from_env() {
        let provider: Box<dyn ModelProvider> = Box::new(provider);
        debug_assert!(provider.capabilities().text);
        return provider;
    }
    let provider: Box<dyn ModelProvider> = Box::new(MockStreamer);
    debug_assert!(provider.capabilities().text);
    provider
}
