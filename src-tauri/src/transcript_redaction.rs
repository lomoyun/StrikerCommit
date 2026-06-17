use serde_json::Value;

use crate::models::TurnTranscriptEntry;

const EXCERPT_LIMIT: usize = 480;
const SUMMARY_LIMIT: usize = 140;
const SECRET_KEYS: &[&str] = &[
    "api_key",
    "apikey",
    "auth",
    "authorization",
    "bearer",
    "cookie",
    "password",
    "secret",
    "token",
];

pub fn transcript_entry(
    role: &str,
    value: &Value,
    timestamp: Option<String>,
) -> TurnTranscriptEntry {
    let mut redacted = false;
    let text = collect_safe_text(value, &mut redacted);
    let excerpt = limit(&text, EXCERPT_LIMIT);
    TurnTranscriptEntry {
        role: role.to_string(),
        summary: limit(&excerpt, SUMMARY_LIMIT),
        excerpt,
        redacted,
        timestamp,
    }
}

fn collect_safe_text(value: &Value, redacted: &mut bool) -> String {
    let mut parts = Vec::new();
    collect_parts(value, redacted, &mut parts);
    parts
        .join(" ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn collect_parts(value: &Value, redacted: &mut bool, parts: &mut Vec<String>) {
    match value {
        Value::String(text) => parts.push(redact_inline(text, redacted)),
        Value::Array(items) => {
            for item in items {
                collect_parts(item, redacted, parts);
            }
        }
        Value::Object(map) => {
            for (key, child) in map {
                if is_secret_key(key) {
                    *redacted = true;
                    parts.push("[redacted]".to_string());
                } else if !["role", "type"].contains(&key.as_str()) {
                    collect_parts(child, redacted, parts);
                }
            }
        }
        _ => {}
    }
}

fn redact_inline(value: &str, redacted: &mut bool) -> String {
    value
        .split_whitespace()
        .map(|token| {
            if looks_secret(token) {
                *redacted = true;
                "[redacted]".to_string()
            } else {
                token.to_string()
            }
        })
        .collect::<Vec<_>>()
        .join(" ")
}

fn looks_secret(token: &str) -> bool {
    let lower = token.to_lowercase();
    lower.starts_with("sk-")
        || lower.starts_with("bearer")
        || lower.contains("api_key=")
        || lower.contains("token=")
        || lower.contains("password=")
}

fn is_secret_key(key: &str) -> bool {
    let normalized = key.to_lowercase();
    SECRET_KEYS.iter().any(|secret| normalized.contains(secret))
}

fn limit(value: &str, limit: usize) -> String {
    value.chars().take(limit).collect()
}
