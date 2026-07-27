use crate::chat::model::{
    AgentRequest, ContextBlock, ContextPriority, ContextSource, ContextVisibility,
};
use crate::chat::types::{ChatRequest, LlmError, Message};

fn chat_req(messages: Vec<(&str, &str)>) -> ChatRequest {
    ChatRequest {
        messages: messages
            .into_iter()
            .map(|(role, content)| Message {
                role: role.to_string(),
                content: content.to_string(),
            })
            .collect(),
        model: Some("model-a".to_string()),
        agent_context: None,
    }
}

#[test]
fn chat_request_converts_system_to_instruction_and_preserves_messages() {
    let req = chat_req(vec![
        ("system", "follow ADW rules"),
        ("user", "hello"),
        ("assistant", "hi"),
    ]);

    let agent_req = AgentRequest::try_from(req).expect("request converts");

    assert_eq!(agent_req.instructions.len(), 1);
    assert_eq!(agent_req.instructions[0].text, "follow ADW rules");
    assert_eq!(agent_req.messages.len(), 2);
    assert_eq!(agent_req.messages[0].content[0].kind(), "text");
    assert_eq!(agent_req.config.model.as_deref(), Some("model-a"));
}

#[test]
fn context_blocks_stay_distinct_from_instructions() {
    let mut agent_req =
        AgentRequest::try_from(chat_req(vec![("user", "explain")])).expect("request converts");
    agent_req.context.push(ContextBlock {
        source: ContextSource::Diff,
        title: "Current diff".to_string(),
        text: "src/main.rs changed".to_string(),
        priority: ContextPriority::High,
        visibility: ContextVisibility::Model,
    });

    assert!(agent_req.instructions.is_empty());
    assert_eq!(agent_req.context.len(), 1);
    assert_eq!(agent_req.context[0].title, "Current diff");
}

#[test]
fn unknown_chat_role_returns_provider_error() {
    let err = AgentRequest::try_from(chat_req(vec![("robot", "hi")]))
        .expect_err("unknown role must fail");

    match err {
        LlmError::Failed(message) => assert!(message.contains("robot")),
        other => panic!("expected LlmError::Failed, got {other:?}"),
    }
}
