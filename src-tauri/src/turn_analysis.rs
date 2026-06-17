use crate::models::{FileChangeStatus, TurnAnalysisSnapshot, TurnFileChange};

pub fn build_turn_analysis(files: &[TurnFileChange], generated_at: &str) -> TurnAnalysisSnapshot {
    let risk_reasons = risk_reasons(files);
    TurnAnalysisSnapshot {
        source: "localRules".to_string(),
        generated_at: generated_at.to_string(),
        risk_score: risk_score(&risk_reasons),
        suggested_verification: suggested_verification(files),
        commit_type: commit_type(files),
        commit_message: commit_message(files),
        included_files: included_files(files),
        excluded_files: excluded_files(files),
        warnings: warnings(files),
        risk_reasons,
    }
}

fn risk_reasons(files: &[TurnFileChange]) -> Vec<String> {
    let mut reasons = Vec::new();
    if files.len() > 10 {
        reasons.push("Large turn touches many files".to_string());
    }
    if files
        .iter()
        .any(|file| matches!(file.status, FileChangeStatus::Deleted))
    {
        reasons.push("Deleted files require review".to_string());
    }
    if files.iter().any(|file| is_config_path(&file.path)) {
        reasons.push("Configuration or schema files changed".to_string());
    }
    if touches_frontend_and_backend(files) {
        reasons.push("Frontend and backend files changed together".to_string());
    }
    if files.iter().any(|file| is_temp_path(&file.path)) {
        reasons.push("Temporary or debug files are present".to_string());
    }
    reasons
}

fn risk_score(reasons: &[String]) -> u32 {
    (reasons.len() as u32 * 20).min(100)
}

fn suggested_verification(files: &[TurnFileChange]) -> Vec<String> {
    if files.iter().any(|file| is_test_path(&file.path)) {
        vec!["Run changed tests".to_string()]
    } else if touches_frontend_and_backend(files) {
        vec![
            "Run frontend build".to_string(),
            "Run backend tests".to_string(),
        ]
    } else {
        vec!["Review scoped diff".to_string()]
    }
}

fn commit_type(files: &[TurnFileChange]) -> String {
    if files.iter().all(|file| file.path.ends_with(".md")) {
        "docs".to_string()
    } else if files.iter().any(|file| is_test_path(&file.path)) {
        "test".to_string()
    } else {
        "chore".to_string()
    }
}

fn commit_message(files: &[TurnFileChange]) -> String {
    let scope = files
        .iter()
        .find_map(|file| file.path.split('/').nth(1))
        .unwrap_or("session");
    format!("{}({scope}): review turn changes", commit_type(files))
}

fn included_files(files: &[TurnFileChange]) -> Vec<String> {
    files
        .iter()
        .filter(|file| !is_temp_path(&file.path))
        .map(|file| file.path.clone())
        .collect()
}

fn excluded_files(files: &[TurnFileChange]) -> Vec<String> {
    files
        .iter()
        .filter(|file| is_temp_path(&file.path))
        .map(|file| file.path.clone())
        .collect()
}

fn warnings(files: &[TurnFileChange]) -> Vec<String> {
    if files.is_empty() {
        vec!["No files linked to this turn".to_string()]
    } else {
        Vec::new()
    }
}

fn touches_frontend_and_backend(files: &[TurnFileChange]) -> bool {
    files.iter().any(|file| file.path.starts_with("src/"))
        && files.iter().any(|file| file.path.starts_with("src-tauri/"))
}

fn is_config_path(path: &str) -> bool {
    path.contains("schema") || path.ends_with(".json") || path.ends_with(".toml")
}

fn is_test_path(path: &str) -> bool {
    path.contains("test") || path.contains("__tests__")
}

fn is_temp_path(path: &str) -> bool {
    let normalized = path.to_lowercase();
    normalized.contains("tmp")
        || normalized.contains("temp")
        || normalized.contains("debug")
        || normalized.ends_with(".log")
}
