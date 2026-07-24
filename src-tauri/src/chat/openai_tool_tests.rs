use async_openai::types::chat::CreateChatCompletionStreamResponse;
use serde_json::json;

use crate::chat::model::{AgentMessage, AgentRequest, AgentRole, ContentBlock, GenerationConfig};
use crate::chat::model_event::{ModelEvent, ModelStepOutput};
use crate::chat::openai_model::OpenAiToolCallAssembler;
use crate::chat::openai_request::build_openai_request_with_tools;
use crate::chat::tools::ToolDefinition;

fn request_with_tool_history() -> AgentRequest {
    AgentRequest {
        instructions: Vec::new(),
        context: Vec::new(),
        messages: vec![
            AgentMessage {
                role: AgentRole::Assistant,
                content: vec![ContentBlock::ToolCall {
                    id: "call-1".to_string(),
                    name: "lookup".to_string(),
                    arguments_json: r#"{"query":"risk"}"#.to_string(),
                }],
            },
            AgentMessage {
                role: AgentRole::Tool,
                content: vec![ContentBlock::ToolResult {
                    id: "call-1".to_string(),
                    content: "risk data".to_string(),
                }],
            },
        ],
        config: GenerationConfig { model: None },
        metadata: Default::default(),
    }
}

fn tool_definition() -> ToolDefinition {
    ToolDefinition::read_only(
        "lookup",
        "lookup repository evidence",
        r#"{"type":"object","required":["query"],"properties":{"query":{"type":"string"}}}"#,
    )
}

#[test]
fn compiles_tool_definitions_calls_and_results() {
    let request = build_openai_request_with_tools(
        request_with_tool_history(),
        "fallback-model",
        vec![tool_definition()],
    )
    .expect("tool request compiles");
    let value = serde_json::to_value(request).expect("request serializes");

    assert_eq!(value["tools"][0]["function"]["name"], "lookup");
    assert_eq!(value["tool_choice"], "auto");
    assert_eq!(value["messages"][0]["tool_calls"][0]["id"], "call-1");
    assert_eq!(value["messages"][1]["tool_call_id"], "call-1");
    assert_eq!(value["messages"][1]["content"], "risk data");
}

#[test]
fn rejects_invalid_tool_schema() {
    let mut definition = tool_definition();
    definition.input_schema_json = "{bad schema".to_string();

    let error = build_openai_request_with_tools(
        request_with_tool_history(),
        "fallback-model",
        vec![definition],
    )
    .expect_err("invalid schema must fail");

    assert!(format!("{error:?}").contains("lookup"));
}

#[test]
fn assembles_split_and_interleaved_tool_calls() {
    let mut assembler = OpenAiToolCallAssembler::default();
    let mut events = assembler
        .apply_response(stream_response(json!([
            tool_chunk(0, Some("call-1"), Some("lookup"), Some("{\"query\":")),
            tool_chunk(1, Some("call-2"), Some("inspect"), Some("{\"path\":"))
        ])))
        .expect("first chunks parse");
    events.extend(
        assembler
            .apply_response(stream_response(json!([
                tool_chunk(0, None, None, Some("\"risk\"}")),
                tool_chunk(1, None, None, Some("\"src/lib.rs\"}"))
            ])))
            .expect("second chunks parse"),
    );
    events.extend(assembler.finish().expect("calls finish"));
    events.push(ModelEvent::Done);

    let output = ModelStepOutput::from_events(events).expect("events normalize");
    assert!(output.assistant_text.is_empty());
    assert_eq!(output.tool_calls.len(), 2);
    assert_eq!(output.tool_calls[0].id, "call-1");
    assert_eq!(output.tool_calls[0].arguments_json, r#"{"query":"risk"}"#);
    assert_eq!(output.tool_calls[1].id, "call-2");
    assert_eq!(
        output.tool_calls[1].arguments_json,
        r#"{"path":"src/lib.rs"}"#
    );
}

#[test]
fn incomplete_tool_call_returns_recoverable_parser_error() {
    let mut assembler = OpenAiToolCallAssembler::default();
    assembler
        .apply_response(stream_response(json!([tool_chunk(
            0,
            Some("call-1"),
            None,
            Some("{}")
        )])))
        .expect("chunk is retained");

    let error = assembler.finish().expect_err("missing name must fail");
    assert!(error.contains("without a name"));
}

fn tool_chunk(
    index: u32,
    id: Option<&str>,
    name: Option<&str>,
    arguments: Option<&str>,
) -> serde_json::Value {
    json!({
        "index": index,
        "id": id,
        "type": "function",
        "function": { "name": name, "arguments": arguments }
    })
}

fn stream_response(tool_calls: serde_json::Value) -> CreateChatCompletionStreamResponse {
    serde_json::from_value(json!({
        "id": "chunk-1",
        "choices": [{
            "index": 0,
            "delta": {
                "content": null,
                "function_call": null,
                "tool_calls": tool_calls,
                "role": null,
                "refusal": null
            },
            "finish_reason": null,
            "logprobs": null
        }],
        "created": 1,
        "model": "gpt-test",
        "service_tier": null,
        "system_fingerprint": null,
        "object": "chat.completion.chunk",
        "usage": null
    }))
    .expect("valid synthetic response")
}
