use serde::{Deserialize, Serialize};

use crate::error::AppError;
use crate::models::AgentRunEvent;

pub const AGENT_PROTOCOL_VERSION: &str = "1";
pub const MAX_PROTOCOL_LINE_BYTES: usize = 256 * 1024;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentProtocolEnvelope {
    pub protocol_version: String,
    pub message_id: String,
    pub correlation_id: Option<String>,
    pub payload: AgentProtocolPayload,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(
    tag = "type",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum AgentProtocolPayload {
    Hello {
        client_name: String,
        requested_capabilities: Vec<String>,
    },
    HelloAck {
        worker_name: String,
        capabilities: Vec<String>,
        supports_resume: bool,
    },
    Run {
        run_id: String,
        conversation_id: String,
        input: String,
        resume_pack: Option<AgentResumePack>,
    },
    Cancel {
        run_id: String,
    },
    Shutdown,
    Heartbeat,
    Event {
        run_id: String,
        event: AgentRunEvent,
    },
    Diagnostic {
        level: String,
        message: String,
        dropped_bytes: usize,
    },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentResumePack {
    pub summary: String,
    pub recent_messages: Vec<AgentResumeMessage>,
    pub incomplete_run: Option<String>,
    pub context_references: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AgentResumeMessage {
    pub role: String,
    pub content: String,
}

impl AgentProtocolEnvelope {
    pub fn new(message_id: String, payload: AgentProtocolPayload) -> Self {
        Self {
            protocol_version: AGENT_PROTOCOL_VERSION.into(),
            message_id,
            correlation_id: None,
            payload,
        }
    }
}

pub fn parse_envelope(line: &[u8]) -> Result<AgentProtocolEnvelope, AppError> {
    if line.len() > MAX_PROTOCOL_LINE_BYTES {
        return Err(AppError::agent_protocol(
            "Agent protocol message is too large",
            format!("received {} bytes", line.len()),
        ));
    }
    let envelope: AgentProtocolEnvelope = serde_json::from_slice(line).map_err(|error| {
        AppError::agent_protocol("Agent returned malformed JSON", error.to_string())
    })?;
    if envelope.protocol_version != AGENT_PROTOCOL_VERSION {
        return Err(AppError::agent_protocol(
            "Agent protocol version is not supported",
            format!("received version {}", envelope.protocol_version),
        ));
    }
    Ok(envelope)
}

pub fn encode_envelope(envelope: &AgentProtocolEnvelope) -> Result<Vec<u8>, AppError> {
    let mut encoded = serde_json::to_vec(envelope).map_err(|error| {
        AppError::agent_protocol("Agent message could not be encoded", error.to_string())
    })?;
    if encoded.len() > MAX_PROTOCOL_LINE_BYTES {
        return Err(AppError::agent_protocol(
            "Agent protocol message is too large",
            format!("encoded {} bytes", encoded.len()),
        ));
    }
    encoded.push(b'\n');
    Ok(encoded)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn envelope_round_trip_preserves_camel_case_contract() {
        let envelope = AgentProtocolEnvelope::new(
            "message-1".into(),
            AgentProtocolPayload::HelloAck {
                worker_name: "mock".into(),
                capabilities: vec!["review".into()],
                supports_resume: true,
            },
        );
        let encoded = encode_envelope(&envelope).expect("envelope should encode");
        let json = String::from_utf8(encoded.clone()).expect("protocol should be utf-8");
        let decoded = parse_envelope(&encoded).expect("envelope should decode");
        assert!(json.contains("protocolVersion"));
        assert!(json.contains("supportsResume"));
        assert_eq!(envelope, decoded);
    }

    #[test]
    fn parser_rejects_wrong_version_and_oversized_line() {
        let invalid = br#"{"protocolVersion":"2","messageId":"x","correlationId":null,"payload":{"type":"heartbeat"}}"#;
        assert!(parse_envelope(invalid).is_err());
        assert!(parse_envelope(&vec![b'x'; MAX_PROTOCOL_LINE_BYTES + 1]).is_err());
    }
}
