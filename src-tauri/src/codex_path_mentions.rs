use serde_json::Value;

const PATH_SUFFIXES: &[&str] = &[
    ".rs", ".ts", ".tsx", ".js", ".json", ".md", ".toml", ".css", ".py", ".mjs",
];

pub fn collect_paths(value: &Value, paths: &mut Vec<String>) {
    match value {
        Value::String(text) => {
            for token in text.split_whitespace().filter_map(clean_path_token) {
                paths.push(token);
            }
        }
        Value::Object(map) => {
            for child in map.values() {
                collect_paths(child, paths);
            }
        }
        Value::Array(items) => {
            for child in items {
                collect_paths(child, paths);
            }
        }
        _ => {}
    }
}

fn clean_path_token(value: &str) -> Option<String> {
    let token = value.trim_matches(|char: char| {
        matches!(
            char,
            '"' | '\'' | '`' | ',' | ';' | ':' | '(' | ')' | '[' | ']'
        )
    });
    let normalized = token.replace('\\', "/");
    (normalized.contains('/')
        && PATH_SUFFIXES
            .iter()
            .any(|suffix| normalized.ends_with(suffix)))
    .then_some(normalized)
}
