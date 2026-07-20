// LLM protocol layer: the streaming trait + the Mock implementation +
// provider selection.
//
// The IPC event/error types live in `types.rs`; provider request input uses
// the internal IR from `model.rs`. The OpenAI-compatible streamer lives in
// `openai.rs`. This file owns the `LlmStreamer` trait, the local-first
// `MockStreamer`, and `select_streamer`.

use std::time::Duration;

use futures::channel::mpsc;
use futures::sink::SinkExt;
use futures::stream::{BoxStream, StreamExt};
use tokio::time::sleep;
use tokio_util::sync::CancellationToken;

use crate::chat::model::{AgentRequest, AgentRole, ProviderCapabilities};
use crate::chat::types::{ChatStreamEvent, LlmError};

const MOCK_CHANNEL_CAPACITY: usize = 8;

// --- Trait -----------------------------------------------------------------

/// Streaming LLM trait. Coexists with the synchronous `SummaryProvider` /
/// `CommitProvider` traits; it does not replace them.
///
/// Implementations return a `BoxStream` of `ChatStreamEvent`. The service
/// layer forwards events to the Tauri `Channel` and interprets terminal
/// outcomes for persistence.
pub trait LlmStreamer: Send + Sync {
    fn capabilities(&self) -> ProviderCapabilities;

    fn stream(
        &self,
        req: AgentRequest,
        cancel: CancellationToken,
    ) -> Result<BoxStream<'static, ChatStreamEvent>, LlmError>;
}

// --- Mock implementation ---------------------------------------------------

/// Deterministic mock streamer used for harness validation and as the
/// automatic fallback when no API key is configured. Yields a fixed
/// sequence of deltas with small sleeps so cancellation is observable,
/// then emits `Usage` + `Done`.
pub struct MockStreamer;

impl MockStreamer {
    pub(crate) const DELTAS: &'static [&'static str] = &["Hello", " from ", "ADW agent."];
    const STEP_DELAY: Duration = Duration::from_millis(10);

    fn build_stream(
        req: AgentRequest,
        cancel: CancellationToken,
    ) -> BoxStream<'static, ChatStreamEvent> {
        let (tx, rx) = mpsc::channel::<ChatStreamEvent>(MOCK_CHANNEL_CAPACITY);
        tokio::spawn(Self::produce(req, tx, cancel));
        rx.boxed()
    }

    async fn produce(
        req: AgentRequest,
        mut tx: mpsc::Sender<ChatStreamEvent>,
        cancel: CancellationToken,
    ) {
        if !req.messages.iter().any(|m| m.role == AgentRole::User) {
            let _ = tx
                .send(ChatStreamEvent::Done {
                    full_text: String::new(),
                })
                .await;
            return;
        }

        let deltas: Vec<String> = Self::DELTAS.iter().map(|s| (*s).to_string()).collect();
        let total_output: u32 = deltas.iter().map(|d| d.len() as u32).sum();
        let input_tokens = req.messages.len() as u32;

        for delta in &deltas {
            if !Self::await_step(&cancel).await {
                let _ = tx.send(ChatStreamEvent::Canceled).await;
                return;
            }
            if tx
                .send(ChatStreamEvent::Delta {
                    text: delta.clone(),
                })
                .await
                .is_err()
            {
                return;
            }
        }
        let _ = tx
            .send(ChatStreamEvent::Usage {
                input_tokens,
                output_tokens: total_output,
            })
            .await;
        let _ = tx
            .send(ChatStreamEvent::Done {
                full_text: deltas.concat(),
            })
            .await;
    }

    async fn await_step(cancel: &CancellationToken) -> bool {
        tokio::select! {
            _ = cancel.cancelled() => false,
            _ = sleep(Self::STEP_DELAY) => true,
        }
    }
}

impl LlmStreamer for MockStreamer {
    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities::text_with_context()
    }

    fn stream(
        &self,
        req: AgentRequest,
        cancel: CancellationToken,
    ) -> Result<BoxStream<'static, ChatStreamEvent>, LlmError> {
        Ok(Self::build_stream(req, cancel))
    }
}

// --- Provider selection ----------------------------------------------------

/// Select the active streamer. A configured `ADW_LLM_API_KEY` enables the
/// OpenAI-compatible streamer; missing key falls back to deterministic mock
/// mode so the harness remains local-first and browser/dev setups do not
/// require network access.
pub fn select_streamer() -> Box<dyn LlmStreamer> {
    if let Some(streamer) = crate::chat::openai::OpenAiStreamer::from_env() {
        let streamer: Box<dyn LlmStreamer> = Box::new(streamer);
        debug_assert!(streamer.capabilities().text);
        return streamer;
    }
    let streamer: Box<dyn LlmStreamer> = Box::new(MockStreamer);
    debug_assert!(streamer.capabilities().text);
    streamer
}
