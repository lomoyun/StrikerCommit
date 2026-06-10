# Backend Database Guidelines

ADW stores local Task Timeline data, snapshots, settings, and analysis metadata in SQLite. Persistence must support local-first use and future migrations.

## Ownership

- SQLite access belongs in `src-tauri/src/core/storage/` or an equivalent storage module.
- Product services call storage interfaces; Tauri commands must not issue raw SQL directly.
- Migrations are part of the app, not ad hoc setup instructions.

## Schema Scope For MVP

The first schema should support:

- `tasks`: id, title, status, created_at, updated_at, archived_at.
- `task_snapshots`: task_id, repository_path, branch, prompt, summary, change_stats, created_at.
- `settings`: AI provider configuration metadata and UI preferences. Never store raw secrets unless the platform secure store is used.
- `analysis_runs`: optional records for diff, cleanup, summary, and commit suggestion outputs when they need history.

## Query Rules

- Use parameterized SQL only. Never format user paths, task titles, prompts, or AI output into SQL strings.
- Use transactions when updating a task and its snapshot together.
- Store timestamps in a consistent UTC format.
- Persist repository paths as strings for display, but convert to `PathBuf` for filesystem operations.
- Store large diff contents by reference or snapshot metadata first; avoid making SQLite the default home for huge raw diffs.

## Migration Rules

- Every schema change must have a migration with a monotonic version.
- Migrations must be idempotent at the application level: the app can start repeatedly without corrupting state.
- Do not delete user timeline data in migrations. If a destructive migration is unavoidable, write an explicit backup or export plan first.

## Testing

Storage code should have tests using a temporary SQLite database. Cover:

- Fresh database initialization.
- Re-running migrations.
- Task create/list/archive.
- Snapshot write and read.
- Invalid input errors.

## Forbidden Patterns

- Raw SQL in Tauri command handlers.
- Hard-coded absolute database paths.
- Storing API keys or model credentials in plain SQLite by default.
- Using local time for persisted task history.
