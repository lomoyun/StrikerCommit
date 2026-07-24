use std::collections::BTreeMap;

use async_openai::config::OpenAIConfig;
use async_openai::types::chat::{
    ChatCompletionMessageToolCallChunk, CreateChatCompletionRequest,
    CreateChatCompletionStreamResponse,
};
use async_openai::Client;
use futures::channel::mpsc;
use futures::sink::SinkExt;
use futures::stream::{BoxStream, StreamExt};
use tokio_util::sync::CancellationToken;

use crate::chat::model::{AgentRequest, ProviderCapabilities};
use crate::chat::model_event::{ModelEvent, TokenUsage};
use crate::chat::openai::{map_openai_error, OpenAiStreamer, OPENAI_CHANNEL_CAPACITY};
use crate::chat::openai_request::build_openai_request_with_tools;
use crate::chat::provider::ModelProvider;
use crate::chat::tools::ToolDefinition;
use crate::chat::types::{ChatStreamEvent, LlmError};

impl ModelProvider for OpenAiStreamer {
    fn capabilities(&self) -> ProviderCapabilities {
        ProviderCapabilities {
            text: true,
            context: true,
            tools: true,
            multimodal: false,
        }
    }

    fn stream_step(
        &self,
        request: AgentRequest,
        tools: Vec<ToolDefinition>,
        cancel: CancellationToken,
    ) -> Result<BoxStream<'static, ModelEvent>, LlmError> {
        let request = build_openai_request_with_tools(request, &self.model, tools)?;
        let client = self.client.clone();
        let (tx, rx) = mpsc::channel(OPENAI_CHANNEL_CAPACITY);
        tokio::spawn(produce_model_events(client, request, tx, cancel));
        Ok(rx.boxed())
    }
}

async fn produce_model_events(
    client: Client<OpenAIConfig>,
    request: CreateChatCompletionRequest,
    mut tx: mpsc::Sender<ModelEvent>,
    cancel: CancellationToken,
) {
    let mut stream = match client.chat().create_stream(request).await {
        Ok(stream) => stream,
        Err(error) => {
            let _ = tx.send(error_event(map_openai_error(error))).await;
            return;
        }
    };
    let mut assembler = OpenAiToolCallAssembler::default();

    loop {
        tokio::select! {
            _ = cancel.cancelled() => {
                let _ = tx.send(ModelEvent::Canceled).await;
                return;
            }
            item = stream.next() => match item {
                Some(Ok(response)) => {
                    match assembler.apply_response(response) {
                        Ok(events) => {
                            if !send_events(&mut tx, events).await {
                                return;
                            }
                        }
                        Err(message) => {
                            let _ = tx.send(protocol_error(message)).await;
                            return;
                        }
                    }
                }
                Some(Err(error)) => {
                    let _ = tx.send(error_event(map_openai_error(error))).await;
                    return;
                }
                None => {
                    match assembler.finish() {
                        Ok(events) => {
                            if send_events(&mut tx, events).await {
                                let _ = tx.send(ModelEvent::Done).await;
                            }
                        }
                        Err(message) => {
                            let _ = tx.send(protocol_error(message)).await;
                        }
                    }
                    return;
                }
            }
        }
    }
}

async fn send_events(tx: &mut mpsc::Sender<ModelEvent>, events: Vec<ModelEvent>) -> bool {
    for event in events {
        if tx.send(event).await.is_err() {
            return false;
        }
    }
    true
}

fn error_event(error: LlmError) -> ModelEvent {
    let ChatStreamEvent::Error {
        code,
        message,
        recoverable,
    } = error.to_event()
    else {
        unreachable!("LlmError always maps to an error event")
    };
    ModelEvent::Error {
        code,
        message,
        recoverable,
    }
}

fn protocol_error(message: String) -> ModelEvent {
    ModelEvent::Error {
        code: "AiProviderInvalidToolCall".to_string(),
        message,
        recoverable: true,
    }
}

#[derive(Debug, Default)]
pub(crate) struct OpenAiToolCallAssembler {
    calls: BTreeMap<(u32, u32), ToolCallBuilder>,
}

impl OpenAiToolCallAssembler {
    pub(crate) fn apply_response(
        &mut self,
        response: CreateChatCompletionStreamResponse,
    ) -> Result<Vec<ModelEvent>, String> {
        let mut events = Vec::new();
        for choice in response.choices {
            if let Some(text) = choice.delta.content {
                events.push(ModelEvent::Delta { text });
            }
            for chunk in choice.delta.tool_calls.unwrap_or_default() {
                self.apply_tool_chunk(choice.index, chunk, &mut events);
            }
        }
        if let Some(usage) = response.usage {
            events.push(ModelEvent::Usage(TokenUsage {
                input_tokens: usage.prompt_tokens,
                output_tokens: usage.completion_tokens,
            }));
        }
        Ok(events)
    }

    fn apply_tool_chunk(
        &mut self,
        choice_index: u32,
        chunk: ChatCompletionMessageToolCallChunk,
        events: &mut Vec<ModelEvent>,
    ) {
        let builder = self.calls.entry((choice_index, chunk.index)).or_default();
        if let Some(id) = chunk.id {
            builder.id = Some(id);
        }
        let arguments = chunk.function.and_then(|function| {
            if let Some(name) = function.name {
                builder.name = Some(name);
            }
            function.arguments
        });
        builder.start_if_ready(events);
        if let Some(arguments) = arguments {
            builder.arguments.push_str(&arguments);
            if let Some(id) = builder.started_id() {
                events.push(ModelEvent::ToolCallDelta {
                    id,
                    arguments_delta: arguments,
                });
            }
        }
    }

    pub(crate) fn finish(&mut self) -> Result<Vec<ModelEvent>, String> {
        let mut events = Vec::new();
        for (_, mut builder) in std::mem::take(&mut self.calls) {
            builder.start_if_ready(&mut events);
            let id = builder
                .id
                .ok_or_else(|| "OpenAI tool call completed without an id".to_string())?;
            let name = builder
                .name
                .ok_or_else(|| format!("OpenAI tool call '{id}' completed without a name"))?;
            events.push(ModelEvent::ToolCallDone {
                id,
                name,
                arguments_json: builder.arguments,
            });
        }
        Ok(events)
    }
}

#[derive(Debug, Default)]
struct ToolCallBuilder {
    id: Option<String>,
    name: Option<String>,
    arguments: String,
    started: bool,
}

impl ToolCallBuilder {
    fn start_if_ready(&mut self, events: &mut Vec<ModelEvent>) {
        if self.started {
            return;
        }
        let (Some(id), Some(name)) = (&self.id, &self.name) else {
            return;
        };
        events.push(ModelEvent::ToolCallStart {
            id: id.clone(),
            name: name.clone(),
        });
        if !self.arguments.is_empty() {
            events.push(ModelEvent::ToolCallDelta {
                id: id.clone(),
                arguments_delta: self.arguments.clone(),
            });
        }
        self.started = true;
    }

    fn started_id(&self) -> Option<String> {
        self.started.then(|| self.id.clone()).flatten()
    }
}
