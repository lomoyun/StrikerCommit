use std::path::Path;

use rusqlite::params;

use crate::error::AppError;
use crate::models::{
    AgentTemplate, CreateAgentTemplateInput, ProjectAgentBinding, UpdateAgentTemplateInput,
    UpsertProjectAgentBindingInput,
};
use crate::storage::agent_registry_rows::{
    canonical_directory, ensure_system_binding, ensure_system_template, get_binding_row,
    get_template_row, insert_template, map_binding, map_template, require_change,
    upsert_binding_row, validate_template_fields, SYSTEM_TEMPLATE_ID,
};
use crate::storage::agent_values::{to_json, to_storage_error, utc_timestamp};
use crate::storage::migrations::open_database;
use crate::storage::task_store::unique_id;

pub fn list_templates(database_path: &Path) -> Result<Vec<AgentTemplate>, AppError> {
    let connection = open_database(database_path)?;
    ensure_system_template(&connection)?;
    let mut statement = connection
        .prepare(
            "SELECT id,name,description,adapter_kind,protocol_version,executable,
             arguments_json,capabilities_json,default_model,is_system,created_at,updated_at
             FROM agent_templates ORDER BY is_system DESC, updated_at DESC, name ASC",
        )
        .map_err(to_storage_error)?;
    let rows = statement
        .query_map([], map_template)
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;
    Ok(rows)
}

pub fn create_template(
    database_path: &Path,
    input: CreateAgentTemplateInput,
) -> Result<AgentTemplate, AppError> {
    validate_template_fields(&input.name, &input.executable)?;
    let now = utc_timestamp();
    let template = AgentTemplate {
        id: unique_id("agent-template"),
        name: input.name.trim().to_string(),
        description: input.description.trim().to_string(),
        adapter_kind: "jsonLinesStdio".into(),
        protocol_version: "1".into(),
        executable: input.executable.trim().to_string(),
        arguments: input.arguments,
        capabilities: input.capabilities,
        default_model: trimmed_option(input.default_model),
        is_system: false,
        created_at: now.clone(),
        updated_at: now,
    };
    insert_template(&open_database(database_path)?, &template)?;
    Ok(template)
}

pub fn update_template(
    database_path: &Path,
    input: UpdateAgentTemplateInput,
) -> Result<AgentTemplate, AppError> {
    validate_editable_template(&input)?;
    let connection = open_database(database_path)?;
    let changed = connection
        .execute(
            "UPDATE agent_templates SET name=?1,description=?2,executable=?3,
             arguments_json=?4,capabilities_json=?5,default_model=?6,updated_at=?7
             WHERE id=?8 AND is_system=0",
            params![
                input.name.trim(),
                input.description.trim(),
                input.executable.trim(),
                to_json(&input.arguments)?,
                to_json(&input.capabilities)?,
                trimmed_option(input.default_model),
                utc_timestamp(),
                input.id
            ],
        )
        .map_err(to_storage_error)?;
    require_change(changed, "Agent template was not found")?;
    get_template_row(&connection, &input.id)
}

pub fn delete_template(database_path: &Path, template_id: &str) -> Result<(), AppError> {
    reject_system_template(template_id, "deleted")?;
    let connection = open_database(database_path)?;
    let bindings: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM project_agent_bindings WHERE template_id=?1",
            params![template_id],
            |row| row.get(0),
        )
        .map_err(to_storage_error)?;
    if bindings > 0 {
        return Err(AppError::validation(
            "Remove this Agent from its projects before deleting the template",
            "delete_agent_template found active project bindings",
        ));
    }
    let changed = connection
        .execute(
            "DELETE FROM agent_templates WHERE id=?1 AND is_system=0",
            params![template_id],
        )
        .map_err(to_storage_error)?;
    require_change(changed, "Agent template was not found")
}

pub fn get_template(database_path: &Path, template_id: &str) -> Result<AgentTemplate, AppError> {
    let connection = open_database(database_path)?;
    ensure_system_template(&connection)?;
    get_template_row(&connection, template_id)
}

pub fn list_bindings(
    database_path: &Path,
    repository_path: &str,
) -> Result<Vec<ProjectAgentBinding>, AppError> {
    let repository = canonical_directory(repository_path, "repository")?;
    let connection = open_database(database_path)?;
    ensure_system_template(&connection)?;
    ensure_system_binding(&connection, &repository)?;
    let mut statement = connection
        .prepare(
            "SELECT id,template_id,repository_path,display_name,working_directory,
             argument_overrides_json,environment_secret_refs_json,permissions_json,
             enabled,restart_policy,created_at,updated_at
             FROM project_agent_bindings WHERE repository_path=?1
             ORDER BY template_id=?2 DESC, updated_at DESC",
        )
        .map_err(to_storage_error)?;
    let rows = statement
        .query_map(
            params![repository.to_string_lossy(), SYSTEM_TEMPLATE_ID],
            map_binding,
        )
        .map_err(to_storage_error)?
        .collect::<Result<Vec<_>, _>>()
        .map_err(to_storage_error)?;
    Ok(rows)
}

pub fn upsert_binding(
    database_path: &Path,
    input: UpsertProjectAgentBindingInput,
) -> Result<ProjectAgentBinding, AppError> {
    let repository = canonical_directory(&input.repository_path, "repository")?;
    let working = canonical_directory(&input.working_directory, "working directory")?;
    if !working.starts_with(&repository) {
        return Err(AppError::validation(
            "Agent working directory must be inside the selected repository",
            "project Agent binding escaped the repository boundary",
        ));
    }
    let connection = open_database(database_path)?;
    ensure_system_template(&connection)?;
    get_template_row(&connection, &input.template_id)?;
    let binding = build_binding(input, repository, working);
    upsert_binding_row(&connection, &binding)?;
    get_binding_row(&connection, &binding.id)
}

pub fn remove_binding(database_path: &Path, binding_id: &str) -> Result<(), AppError> {
    let connection = open_database(database_path)?;
    let binding = get_binding_row(&connection, binding_id)?;
    reject_system_template(&binding.template_id, "removed")?;
    let changed = connection
        .execute(
            "DELETE FROM project_agent_bindings WHERE id=?1",
            params![binding_id],
        )
        .map_err(to_storage_error)?;
    require_change(changed, "Project Agent binding was not found")
}

pub fn get_binding(
    database_path: &Path,
    binding_id: &str,
) -> Result<ProjectAgentBinding, AppError> {
    get_binding_row(&open_database(database_path)?, binding_id)
}

fn build_binding(
    input: UpsertProjectAgentBindingInput,
    repository: std::path::PathBuf,
    working: std::path::PathBuf,
) -> ProjectAgentBinding {
    let now = utc_timestamp();
    ProjectAgentBinding {
        id: input.id.unwrap_or_else(|| unique_id("agent-binding")),
        template_id: input.template_id,
        repository_path: repository.to_string_lossy().into_owned(),
        display_name: input.display_name.trim().to_string(),
        working_directory: working.to_string_lossy().into_owned(),
        argument_overrides: input.argument_overrides,
        environment_secret_refs: input.environment_secret_refs,
        permissions: input.permissions,
        enabled: input.enabled,
        restart_policy: input.restart_policy,
        created_at: now.clone(),
        updated_at: now,
    }
}

fn validate_editable_template(input: &UpdateAgentTemplateInput) -> Result<(), AppError> {
    validate_template_fields(&input.name, &input.executable)?;
    reject_system_template(&input.id, "edited")
}

fn reject_system_template(template_id: &str, action: &str) -> Result<(), AppError> {
    if template_id == SYSTEM_TEMPLATE_ID {
        return Err(AppError::validation(
            format!("The built-in Agent template cannot be {action}"),
            "operation received the system template id",
        ));
    }
    Ok(())
}

fn trimmed_option(value: Option<String>) -> Option<String> {
    value
        .map(|item| item.trim().to_string())
        .filter(|item| !item.is_empty())
}
