use super::*;

#[test]
fn dsh_configuration_protocol_has_no_git_or_arbitrary_process_operations() {
    for name in ["gitCommit", "shell", "run", "toolResult", "readFile"] {
        assert!(serde_json::from_value::<models::Operation>(serde_json::json!(name)).is_err());
    }
}

#[test]
fn conversation_projection_is_idempotent_scoped_and_preserves_adopted_messages() {
    use crate::{models::*, storage::{agent_registry_store, agent_conversation_store as chats, task_store::unique_id}};
    let root = std::env::temp_dir().join(unique_id("dsh-links")); std::fs::create_dir_all(&root).unwrap();
    let repository = root.join("repo"); let other = root.join("other"); std::fs::create_dir_all(&repository).unwrap(); std::fs::create_dir_all(&other).unwrap();
    let database = root.join("adw.sqlite"); let repository = repository.to_string_lossy().into_owned();
    store::ensure_binding(&database,&repository).unwrap(); store::ensure_binding(&database,&repository).unwrap();
    let bindings = agent_registry_store::list_bindings(&database,&repository).unwrap();
    assert_eq!(bindings.iter().filter(|b|b.template_id==store::TEMPLATE_ID).count(),1);
    let binding = bindings.iter().find(|b|b.template_id==store::TEMPLATE_ID).unwrap();
    let conversation = chats::create_conversation(&database,CreateAgentConversationInput { repository_path:repository.clone(),binding_id:binding.id.clone(),title:"DSH test".into(),kind:AgentConversationKind::Direct,parent_conversation_id:None }).unwrap();
    let session = store::bind(&database,&conversation).unwrap();
    assert!(store::session(&database,&other.to_string_lossy(),&conversation.id).is_err());
    let mut native = models::NativeConversation { session_id:session.clone(),title:"DSH test".into(),model:Some("model".into()),provider:Some("fixture".into()),session_usage:serde_json::json!({}),read_only_reason:String::new(),archived:false,revision:1,outcome:None,
        messages:vec![models::NativeMessage { id:format!("{session}:10"),sequence:10,role:"user".into(),text:"hello".into(),usage:None,interrupted:false }] };
    store::project(&database,&conversation.id,&native).unwrap(); store::project(&database,&conversation.id,&native).unwrap();
    let target = bindings.iter().find(|b|b.template_id!=store::TEMPLATE_ID).unwrap();
    let handoff = crate::storage::agent_handoff_store::propose_handoff(&database, ProposeAgentHandoffInput { source_conversation_id:conversation.id.clone(),target_binding_id:target.id.clone(),task:"review".into(),context_references:vec![] }).unwrap();
    chats::append_message(&database,AppendAgentMessageInput { conversation_id:conversation.id.clone(),role:AgentMessageRole::Agent,kind:AgentMessageKind::Handoff,content:"adopted evidence".into(),run_id:None,handoff_id:Some(handoff.id) }).unwrap();
    let prompt = store::with_adopted_evidence(&database,&conversation.id,&native,"continue").unwrap();
    assert!(prompt.contains("adopted evidence"));
    assert!(store::with_adopted_evidence(&database,&conversation.id,&native,&"中".repeat(11000)).is_err());
    native.messages.push(models::NativeMessage { id:format!("{session}:11"),sequence:11,role:"assistant".into(),text:"answer".into(),usage:None,interrupted:false });
    store::project(&database,&conversation.id,&native).unwrap();
    let detail = chats::get_conversation_detail(&database,&conversation.id).unwrap(); assert_eq!(detail.messages.len(),3); assert_eq!(detail.messages[1].content,"adopted evidence");
    assert_eq!(detail.messages[2].content,"answer");
    native.messages.push(models::NativeMessage { id:format!("{session}:12"),sequence:12,role:"user".into(),text:prompt,usage:None,interrupted:false });
    assert_eq!(store::with_adopted_evidence(&database,&conversation.id,&native,"next").unwrap(),"next");
    store::project(&database,&conversation.id,&native).unwrap();
    let connection = crate::storage::migrations::open_database(&database).unwrap();
    connection.execute("UPDATE agent_conversations SET updated_at='unchanged' WHERE id=?1",[&conversation.id]).unwrap();
    store::project(&database,&conversation.id,&native).unwrap();
    assert_eq!(chats::get_conversation_detail(&database,&conversation.id).unwrap().conversation.updated_at,"unchanged");
    native.messages[0].id = format!("{session}:99");
    assert!(store::project(&database,&conversation.id,&native).is_err());
}
