use serde::{Deserialize, Serialize};
use serde_json::Value;
use crate::models::AgentConversationDetail;

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all="camelCase")]
pub enum Operation { ModelState, ModelConnection, ModelSave, ModelSelection, ModelCatalog, PromptState, PromptPreview, PromptSave }
impl Operation { pub fn name(&self) -> &'static str { match self {
    Self::ModelState=>"modelState", Self::ModelConnection=>"modelConnection", Self::ModelSave=>"modelSave", Self::ModelSelection=>"modelSelection", Self::ModelCatalog=>"modelCatalog",
    Self::PromptState=>"promptState", Self::PromptPreview=>"promptPreview", Self::PromptSave=>"promptSave"
} } }
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all="camelCase")]
pub struct NativeMessage { pub id:String, pub sequence:i64, pub role:String, pub text:String, pub usage:Option<Value>, #[serde(default)] pub interrupted:bool }
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all="camelCase")]
pub struct NativeConversation {
    pub session_id:String, pub title:String, pub model:Option<String>, pub provider:Option<String>,
    pub messages:Vec<NativeMessage>, pub session_usage:Value, pub read_only_reason:String,
    pub archived:bool, pub revision:i64, pub outcome:Option<String>,
}
#[derive(Serialize)]
#[serde(rename_all="camelCase")]
pub struct ConversationView { pub detail:AgentConversationDetail, pub native:NativeConversation }
#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
pub struct CreateConversation { pub repository_path:String, pub binding_id:String, pub title:String, pub choice:Option<ModelChoice> }
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelChoice { pub provider:String, pub model:String }
#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
pub struct ConversationChange { pub conversation_id:String, pub repository_path:String, pub revision:i64, pub title:Option<String>, pub archived:Option<bool> }
#[derive(Deserialize)]
#[serde(rename_all="camelCase")]
pub struct StartDshRun {
    #[serde(flatten)] pub run: crate::models::StartAgentRunInput,
    pub review_session_id: Option<String>, pub turn_id: Option<String>,
}
