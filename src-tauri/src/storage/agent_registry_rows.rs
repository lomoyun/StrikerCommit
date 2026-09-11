use std::fs;
use std::path::{Path, PathBuf};

use rusqlite::{params, Connection};

use crate::error::AppError;
use crate::models::{AgentRestartPolicy, AgentTemplate, ProjectAgentBinding};
use crate::storage::agent_values::{from_row_json, to_json, to_storage_error, utc_timestamp};
use crate::storage::task_store::unique_id;

pub(super) const SYSTEM_TEMPLATE_ID: &str = "agent-template-system-main";

pub(super) fn ensure_system_template(connection: &Connection) -> Result<(), AppError> {
    connection
        .execute(
            "INSERT OR IGNORE INTO agent_templates
             (id,name,description,adapter_kind,protocol_version,executable,arguments_json,
              capabilities_json,default_model,is_system,created_at,updated_at)
             VALUES (?1,'Project Agent','Built-in provider-neutral project Agent',
                     'inProcess','1','','[]',?2,NULL,1,?3,?3)",
            params![
                SYSTEM_TEMPLATE_ID,
                to_json(&vec!["readRepository", "reviewContext"])?,
                utc_timestamp()
            ],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

pub(super) fn ensure_system_binding(
    connection: &Connection,
    repository: &Path,
) -> Result<(), AppError> {
    let repository = repository.to_string_lossy();
    connection
        .execute(
            "INSERT OR IGNORE INTO project_agent_bindings
             (id,template_id,repository_path,display_name,working_directory,
              argument_overrides_json,environment_secret_refs_json,permissions_json,
              enabled,restart_policy,created_at,updated_at)
             VALUES (?1,?2,?3,'Project Agent',?3,'[]','[]',?4,1,'never',?5,?5)",
            params![
                unique_id("agent-binding"),
                SYSTEM_TEMPLATE_ID,
                repository,
                to_json(&vec!["readRepository", "reviewContext"])?,
                utc_timestamp()
            ],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

pub(super) fn insert_template(
    connection: &Connection,
    template: &AgentTemplate,
) -> Result<(), AppError> {
    connection
        .execute(
            "INSERT INTO agent_templates
             (id,name,description,adapter_kind,protocol_version,executable,arguments_json,
              capabilities_json,default_model,is_system,created_at,updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",
            params![
                template.id,
                template.name,
                template.description,
                template.adapter_kind,
                template.protocol_version,
                template.executable,
                to_json(&template.arguments)?,
                to_json(&template.capabilities)?,
                template.default_model,
                template.is_system,
                template.created_at,
                template.updated_at
            ],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

pub(super) fn upsert_binding_row(
    connection: &Connection,
    binding: &ProjectAgentBinding,
) -> Result<(), AppError> {
    connection
        .execute(
            "INSERT INTO project_agent_bindings
             (id,template_id,repository_path,display_name,working_directory,
              argument_overrides_json,environment_secret_refs_json,permissions_json,
              enabled,restart_policy,created_at,updated_at)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)
             ON CONFLICT(id) DO UPDATE SET template_id=excluded.template_id,
              repository_path=excluded.repository_path, display_name=excluded.display_name,
              working_directory=excluded.working_directory,
              argument_overrides_json=excluded.argument_overrides_json,
              environment_secret_refs_json=excluded.environment_secret_refs_json,
              permissions_json=excluded.permissions_json, enabled=excluded.enabled,
              restart_policy=excluded.restart_policy, updated_at=excluded.updated_at",
            params![
                binding.id,
                binding.template_id,
                binding.repository_path,
                binding.display_name,
                binding.working_directory,
                to_json(&binding.argument_overrides)?,
                to_json(&binding.environment_secret_refs)?,
                to_json(&binding.permissions)?,
                binding.enabled,
                restart_policy_to_str(&binding.restart_policy),
                binding.created_at,
                binding.updated_at
            ],
        )
        .map_err(to_storage_error)?;
    Ok(())
}

pub(super) fn get_template_row(
    connection: &Connection,
    template_id: &str,
) -> Result<AgentTemplate, AppError> {
    connection
        .query_row(
            "SELECT id,name,description,adapter_kind,protocol_version,executable,
             arguments_json,capabilities_json,default_model,is_system,created_at,updated_at
             FROM agent_templates WHERE id=?1",
            params![template_id],
            map_template,
        )
        .map_err(to_storage_error)
}

pub(super) fn get_binding_row(
    connection: &Connection,
    binding_id: &str,
) -> Result<ProjectAgentBinding, AppError> {
    connection
        .query_row(
            "SELECT id,template_id,repository_path,display_name,working_directory,
             argument_overrides_json,environment_secret_refs_json,permissions_json,
             enabled,restart_policy,created_at,updated_at
             FROM project_agent_bindings WHERE id=?1",
            params![binding_id],
            map_binding,
        )
        .map_err(to_storage_error)
}

pub(super) fn map_template(row: &rusqlite::Row<'_>) -> rusqlite::Result<AgentTemplate> {
    Ok(AgentTemplate {
        id: row.get(0)?,
        name: row.get(1)?,
        description: row.get(2)?,
        adapter_kind: row.get(3)?,
        protocol_version: row.get(4)?,
        executable: row.get(5)?,
        arguments: from_row_json(row.get(6)?)?,
        capabilities: from_row_json(row.get(7)?)?,
        default_model: row.get(8)?,
        is_system: row.get(9)?,
        created_at: row.get(10)?,
        updated_at: row.get(11)?,
    })
}

pub(super) fn map_binding(row: &rusqlite::Row<'_>) -> rusqlite::Result<ProjectAgentBinding> {
    let restart_policy: String = row.get(9)?;
    Ok(ProjectAgentBinding {
        id: row.get(0)?,
        template_id: row.get(1)?,
        repository_path: row.get(2)?,
        display_name: row.get(3)?,
        working_directory: row.get(4)?,
        argument_overrides: from_row_json(row.get(5)?)?,
        environment_secret_refs: from_row_json(row.get(6)?)?,
        permissions: from_row_json(row.get(7)?)?,
        enabled: row.get(8)?,
        restart_policy: restart_policy_from_str(&restart_policy),
        created_at: row.get(10)?,
        updated_at: row.get(11)?,
    })
}

pub(super) fn validate_template_fields(name: &str, executable: &str) -> Result<(), AppError> {
    if name.trim().is_empty() || executable.trim().is_empty() {
        return Err(AppError::validation(
            "Agent name and executable are required",
            "Agent template received an empty name or executable",
        ));
    }
    Ok(())
}

pub(super) fn canonical_directory(value: &str, label: &str) -> Result<PathBuf, AppError> {
    let path = fs::canonicalize(value).map_err(|error| {
        AppError::validation(format!("Agent {label} is unavailable"), error.to_string())
    })?;
    if !path.is_dir() {
        return Err(AppError::validation(
            format!("Agent {label} must be a directory"),
            value,
        ));
    }
    Ok(path)
}

pub(super) fn require_change(changed: usize, message: &str) -> Result<(), AppError> {
    (changed > 0)
        .then_some(())
        .ok_or_else(|| AppError::validation(message, "requested Agent record was not found"))
}

fn restart_policy_to_str(value: &AgentRestartPolicy) -> &'static str {
    match value {
        AgentRestartPolicy::Never => "never",
        AgentRestartPolicy::OnFailure => "onFailure",
    }
}

fn restart_policy_from_str(value: &str) -> AgentRestartPolicy {
    match value {
        "onFailure" => AgentRestartPolicy::OnFailure,
        _ => AgentRestartPolicy::Never,
    }
}
