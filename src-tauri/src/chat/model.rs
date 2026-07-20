// Provider-neutral internal model for the Agent chat harness.
//
// IPC still enters through `types::ChatRequest`; this module converts that
// thin wire shape into semantic blocks that provider adapters compile into
// their own request formats.

use crate::chat::types::{ChatRequest, LlmError};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AgentRequest {
    pub instructions: Vec<InstructionBlock>,
    pub context: Vec<ContextBlock>,
    pub messages: Vec<AgentMessage>,
    pub config: GenerationConfig,
    pub metadata: AgentMetadata,
}

impl AgentRequest {
    pub fn from_chat_request(req: ChatRequest) -> Result<Self, LlmError> {
        let mut instructions = Vec::new();
        let mut messages = Vec::new();

        for message in req.messages {
            match AgentRole::from_chat_role(&message.role)? {
                AgentRole::System | AgentRole::Developer => {
                    instructions.push(InstructionBlock::new(message.content));
                }
                role @ (AgentRole::User | AgentRole::Assistant) => {
                    messages.push(AgentMessage::text(role, message.content));
                }
                AgentRole::Tool => {
                    return Err(LlmError::Failed(
                        "tool messages are not supported by the text chat adapter yet".to_string(),
                    ));
                }
            }
        }

        Ok(Self {
            instructions,
            context: Vec::new(),
            messages,
            config: GenerationConfig { model: req.model },
            metadata: AgentMetadata::default(),
        })
    }
}

impl TryFrom<ChatRequest> for AgentRequest {
    type Error = LlmError;

    fn try_from(value: ChatRequest) -> Result<Self, Self::Error> {
        Self::from_chat_request(value)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct InstructionBlock {
    pub text: String,
}

impl InstructionBlock {
    pub fn new(text: String) -> Self {
        Self { text }
    }
}

#[allow(dead_code)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ContextBlock {
    pub source: ContextSource,
    pub title: String,
    pub text: String,
    pub priority: ContextPriority,
    pub visibility: ContextVisibility,
}

#[allow(dead_code)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ContextSource {
    Workspace,
    ReviewSession,
    Turn,
    Diff,
    FactChain,
    ContextPack,
    Other(String),
}

#[allow(dead_code)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ContextPriority {
    System,
    High,
    Normal,
}

#[allow(dead_code)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ContextVisibility {
    Model,
    Ui,
    Both,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AgentMessage {
    pub role: AgentRole,
    pub content: Vec<ContentBlock>,
}

impl AgentMessage {
    pub fn text(role: AgentRole, text: String) -> Self {
        Self {
            role,
            content: vec![ContentBlock::Text(text)],
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AgentRole {
    System,
    Developer,
    User,
    Assistant,
    Tool,
}

impl AgentRole {
    fn from_chat_role(role: &str) -> Result<Self, LlmError> {
        match role.trim().to_ascii_lowercase().as_str() {
            "system" => Ok(Self::System),
            "developer" => Ok(Self::Developer),
            "user" => Ok(Self::User),
            "assistant" => Ok(Self::Assistant),
            "tool" => Ok(Self::Tool),
            other => Err(LlmError::Failed(format!("unsupported chat role: {other}"))),
        }
    }
}

#[allow(dead_code)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ContentBlock {
    Text(String),
    Context(ContextBlock),
    ToolCall {
        id: String,
        name: String,
        arguments_json: String,
    },
    ToolResult {
        id: String,
        content: String,
    },
    Image {
        mime_type: String,
        data_ref: String,
    },
    File {
        mime_type: String,
        name: String,
        data_ref: String,
    },
}

impl ContentBlock {
    pub fn kind(&self) -> &'static str {
        match self {
            Self::Text(_) => "text",
            Self::Context(_) => "context",
            Self::ToolCall { .. } => "toolCall",
            Self::ToolResult { .. } => "toolResult",
            Self::Image { .. } => "image",
            Self::File { .. } => "file",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct GenerationConfig {
    pub model: Option<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct AgentMetadata {
    pub session_id: Option<String>,
}

#[allow(dead_code)]
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ProviderCapabilities {
    pub text: bool,
    pub context: bool,
    pub tools: bool,
    pub multimodal: bool,
}

impl ProviderCapabilities {
    pub fn text_with_context() -> Self {
        Self {
            text: true,
            context: true,
            tools: false,
            multimodal: false,
        }
    }
}
