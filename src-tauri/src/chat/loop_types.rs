#![allow(dead_code)]

use crate::chat::model::{AgentMessage, ContextBlock, InstructionBlock};
use crate::chat::model_event::TokenUsage;

pub const DEFAULT_MAX_STEPS: u32 = 8;
pub const DEFAULT_MAX_TOOL_CALLS_PER_STEP: u32 = 8;
pub const DEFAULT_MAX_TOTAL_TOOL_CALLS: u32 = 32;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AgentLoopInput {
    pub user_message: String,
    pub session_id: Option<String>,
    pub instructions: Vec<InstructionBlock>,
    pub context: Vec<ContextBlock>,
    pub conversation: Vec<AgentMessage>,
    pub config: LoopConfig,
    pub model: Option<String>,
}

impl AgentLoopInput {
    pub fn new(user_message: impl Into<String>) -> Self {
        Self {
            user_message: user_message.into(),
            session_id: None,
            instructions: Vec::new(),
            context: Vec::new(),
            conversation: Vec::new(),
            config: LoopConfig::default(),
            model: None,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct LoopConfig {
    pub max_steps: u32,
    pub max_tool_calls_per_step: u32,
    pub max_total_tool_calls: u32,
    pub timeout_ms: Option<u64>,
    pub allow_destructive_tools: bool,
    pub stop_on_tool_error: bool,
}

impl Default for LoopConfig {
    fn default() -> Self {
        Self {
            max_steps: DEFAULT_MAX_STEPS,
            max_tool_calls_per_step: DEFAULT_MAX_TOOL_CALLS_PER_STEP,
            max_total_tool_calls: DEFAULT_MAX_TOTAL_TOOL_CALLS,
            timeout_ms: None,
            allow_destructive_tools: false,
            stop_on_tool_error: false,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum AgentLoopStatus {
    Idle,
    RunningModel,
    ExecutingTools,
    Final,
    Stopped,
    Canceled,
    Error,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum LoopStopReason {
    FinalAnswer,
    Canceled,
    MaxStepsReached {
        max_steps: u32,
    },
    MaxToolCallsReached {
        limit: u32,
    },
    Timeout,
    ProviderError {
        code: String,
        message: String,
        recoverable: bool,
    },
    ToolError {
        tool_name: String,
        message: String,
    },
    UnsupportedTool {
        name: String,
    },
    ConfirmationRequired {
        tool_name: String,
        call_id: String,
    },
    InvalidInput {
        message: String,
    },
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AgentLoopState {
    pub conversation: Vec<AgentMessage>,
    pub instructions: Vec<InstructionBlock>,
    pub context: Vec<ContextBlock>,
    pub step_index: u32,
    pub total_tool_calls: u32,
    pub status: AgentLoopStatus,
    pub config: LoopConfig,
    pub session_id: Option<String>,
    pub model: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct AgentLoopOutput {
    pub stop_reason: LoopStopReason,
    pub final_text: String,
    pub state: AgentLoopState,
    pub usage: Option<TokenUsage>,
}
