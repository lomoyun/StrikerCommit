#![allow(dead_code)]

use serde_json::Value;

pub const DEFAULT_TOOL_TIMEOUT_MS: u64 = 5_000;
pub const DEFAULT_TOOL_MAX_CALLS_PER_LOOP: u32 = 8;
pub const DEFAULT_TOOL_OUTPUT_CHARS: usize = 4_000;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ToolCall {
    pub id: String,
    pub name: String,
    pub arguments_json: String,
}

impl ToolCall {
    pub fn new(
        id: impl Into<String>,
        name: impl Into<String>,
        arguments_json: impl Into<String>,
    ) -> Self {
        Self {
            id: id.into(),
            name: name.into(),
            arguments_json: arguments_json.into(),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ToolSafety {
    ReadOnly,
    RequiresConfirmation,
    Destructive,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ToolOutputBudget {
    pub max_chars: usize,
}

impl Default for ToolOutputBudget {
    fn default() -> Self {
        Self {
            max_chars: DEFAULT_TOOL_OUTPUT_CHARS,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ToolDefinition {
    pub name: String,
    pub description: String,
    pub input_schema_json: String,
    pub safety: ToolSafety,
    pub output_budget: ToolOutputBudget,
    pub timeout_ms: u64,
    pub max_calls_per_loop: u32,
    pub visible_to_model: bool,
}

impl ToolDefinition {
    pub fn read_only(
        name: impl Into<String>,
        description: impl Into<String>,
        input_schema_json: impl Into<String>,
    ) -> Self {
        Self {
            name: name.into(),
            description: description.into(),
            input_schema_json: input_schema_json.into(),
            safety: ToolSafety::ReadOnly,
            output_budget: ToolOutputBudget::default(),
            timeout_ms: DEFAULT_TOOL_TIMEOUT_MS,
            max_calls_per_loop: DEFAULT_TOOL_MAX_CALLS_PER_LOOP,
            visible_to_model: true,
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ToolExecutionStatus {
    Success,
    Error,
    ConfirmationRequired,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ToolExecutionResult {
    pub call_id: String,
    pub name: String,
    pub status: ToolExecutionStatus,
    pub content: String,
    pub structured_json: Option<String>,
    pub warning: Option<String>,
}

impl ToolExecutionResult {
    pub fn success(
        call_id: impl Into<String>,
        name: impl Into<String>,
        content: impl Into<String>,
    ) -> Self {
        Self {
            call_id: call_id.into(),
            name: name.into(),
            status: ToolExecutionStatus::Success,
            content: content.into(),
            structured_json: None,
            warning: None,
        }
    }

    pub fn error(
        call_id: impl Into<String>,
        name: impl Into<String>,
        content: impl Into<String>,
    ) -> Self {
        Self {
            call_id: call_id.into(),
            name: name.into(),
            status: ToolExecutionStatus::Error,
            content: content.into(),
            structured_json: None,
            warning: None,
        }
    }

    pub fn confirmation_required(
        call_id: impl Into<String>,
        name: impl Into<String>,
        content: impl Into<String>,
    ) -> Self {
        Self {
            call_id: call_id.into(),
            name: name.into(),
            status: ToolExecutionStatus::ConfirmationRequired,
            content: content.into(),
            structured_json: None,
            warning: None,
        }
    }
}

pub trait ToolRegistry: Send + Sync {
    fn list_definitions(&self) -> Vec<ToolDefinition>;

    fn execute(&self, call: &ToolCall) -> ToolExecutionResult;
}

pub fn validate_tool_arguments(call: &ToolCall, input_schema_json: &str) -> Result<Value, String> {
    let arguments = serde_json::from_str::<Value>(&call.arguments_json)
        .map_err(|error| format!("invalid tool arguments JSON: {error}"))?;
    let schema = serde_json::from_str::<Value>(input_schema_json)
        .map_err(|error| format!("invalid tool input schema JSON: {error}"))?;

    validate_value_against_schema(&arguments, &schema, "$")?;
    Ok(arguments)
}

fn validate_value_against_schema(value: &Value, schema: &Value, path: &str) -> Result<(), String> {
    let schema = schema
        .as_object()
        .ok_or_else(|| format!("invalid tool input schema at {path}: expected an object"))?;

    validate_value_type(value, schema, path)?;
    validate_enum(value, schema, path)?;
    validate_object_fields(value, schema, path)
}

fn validate_value_type(
    value: &Value,
    schema: &serde_json::Map<String, Value>,
    path: &str,
) -> Result<(), String> {
    let Some(expected) = schema.get("type") else {
        return Ok(());
    };
    let expected = expected
        .as_str()
        .ok_or_else(|| format!("invalid tool input schema at {path}: type must be a string"))?;
    let matches = match expected {
        "object" => value.is_object(),
        "array" => value.is_array(),
        "string" => value.is_string(),
        "number" => value.is_number(),
        "integer" => value.as_i64().is_some() || value.as_u64().is_some(),
        "boolean" => value.is_boolean(),
        "null" => value.is_null(),
        _ => {
            return Err(format!(
                "invalid tool input schema at {path}: unsupported type '{expected}'"
            ))
        }
    };
    if matches {
        Ok(())
    } else {
        Err(format!(
            "invalid tool arguments at {path}: expected {expected}"
        ))
    }
}

fn validate_enum(
    value: &Value,
    schema: &serde_json::Map<String, Value>,
    path: &str,
) -> Result<(), String> {
    let Some(allowed) = schema.get("enum") else {
        return Ok(());
    };
    let allowed = allowed
        .as_array()
        .ok_or_else(|| format!("invalid tool input schema at {path}: enum must be an array"))?;
    if allowed.contains(value) {
        Ok(())
    } else {
        Err(format!(
            "invalid tool arguments at {path}: value is not allowed"
        ))
    }
}

fn validate_object_fields(
    value: &Value,
    schema: &serde_json::Map<String, Value>,
    path: &str,
) -> Result<(), String> {
    let uses_object_constraints = schema.contains_key("required")
        || schema.contains_key("properties")
        || matches!(schema.get("additionalProperties"), Some(Value::Bool(false)));
    if !uses_object_constraints {
        return Ok(());
    }
    let object = value
        .as_object()
        .ok_or_else(|| format!("invalid tool arguments at {path}: expected object"))?;

    validate_required_fields(object, schema, path)?;
    validate_property_values(object, schema, path)?;
    validate_additional_properties(object, schema, path)
}

fn validate_required_fields(
    object: &serde_json::Map<String, Value>,
    schema: &serde_json::Map<String, Value>,
    path: &str,
) -> Result<(), String> {
    let Some(required) = schema.get("required") else {
        return Ok(());
    };
    let required = required
        .as_array()
        .ok_or_else(|| format!("invalid tool input schema at {path}: required must be an array"))?;
    for field in required {
        let field = field.as_str().ok_or_else(|| {
            format!("invalid tool input schema at {path}: required entries must be strings")
        })?;
        if !object.contains_key(field) {
            return Err(format!(
                "invalid tool arguments at {path}: missing required field '{field}'"
            ));
        }
    }
    Ok(())
}

fn validate_property_values(
    object: &serde_json::Map<String, Value>,
    schema: &serde_json::Map<String, Value>,
    path: &str,
) -> Result<(), String> {
    let Some(properties) = schema.get("properties") else {
        return Ok(());
    };
    let properties = properties.as_object().ok_or_else(|| {
        format!("invalid tool input schema at {path}: properties must be an object")
    })?;
    for (name, property_schema) in properties {
        if let Some(value) = object.get(name) {
            validate_value_against_schema(value, property_schema, &format!("{path}.{name}"))?;
        }
    }
    Ok(())
}

fn validate_additional_properties(
    object: &serde_json::Map<String, Value>,
    schema: &serde_json::Map<String, Value>,
    path: &str,
) -> Result<(), String> {
    if !matches!(schema.get("additionalProperties"), Some(Value::Bool(false))) {
        return Ok(());
    }
    let properties = schema
        .get("properties")
        .and_then(Value::as_object)
        .ok_or_else(|| format!("invalid tool input schema at {path}: properties are required"))?;
    if let Some(field) = object.keys().find(|field| !properties.contains_key(*field)) {
        Err(format!(
            "invalid tool arguments at {path}: unexpected field '{field}'"
        ))
    } else {
        Ok(())
    }
}
