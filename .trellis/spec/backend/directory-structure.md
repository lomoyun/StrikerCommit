# Backend Directory Structure

The backend is the Rust core inside the Tauri application. It should be organized by ADW capability, not by technical utility buckets.

## Expected Layout

When the Tauri project is initialized, use this ownership model:

```text
src-tauri/src/
  main.rs
  commands/
    repository.rs
    tasks.rs
    summary.rs
    cleanup.rs
    commit.rs
  core/
    repository/
      mod.rs
      status.rs
      diff.rs
      commit.rs
    tasks/
      mod.rs
      model.rs
      service.rs
    cleanup/
      mod.rs
      rules.rs
      service.rs
    summary/
      mod.rs
      rules.rs
      service.rs
    ai/
      mod.rs
      provider.rs
      config.rs
    storage/
      mod.rs
      migrations.rs
      task_store.rs
    telemetry/
      mod.rs
      events.rs
  error.rs
  models.rs
```

The exact filenames may evolve, but ownership must remain clear:

- `commands/` exposes Tauri IPC only. It validates raw command arguments and converts service errors into IPC-safe errors.
- `core/` owns business behavior and is testable without a running Tauri window.
- `storage/` owns SQLite connections, migrations, and persistence.
- `models.rs` or module-local `model.rs` owns serde-compatible data types shared with IPC.
- `error.rs` owns the shared backend error taxonomy.

## Module Rules

- Keep filesystem, Git, SQLite, and AI provider side effects behind service functions.
- Do not put repository scanning logic in Tauri command handlers.
- Do not let frontend naming leak into core module names. Prefer product language: `tasks`, `repository`, `cleanup`, `summary`, `commit`, `chat`.
- Keep generated Tauri boilerplate small. Move real logic out of `main.rs`.
- The `chat/` module (agent interaction region) owns the streaming LLM harness: `types.rs` (IPC contract), `provider.rs` (async `LlmStreamer` trait + `MockStreamer`), `service.rs` (conversation state + stream runner), `commands.rs` (`start_chat` / `cancel_chat`). It coexists with the synchronous `summary::provider` / `commit::provider` traits; see [Chat Harness](./chat-harness.md).

## Naming

- Rust modules and files use `snake_case`.
- Public domain types use product nouns: `Task`, `TaskSnapshot`, `RepositoryStatus`, `FileChange`, `CleanupSuggestion`, `CommitSuggestion`.
- Avoid generic names such as `Manager`, `Helper`, or `Utils` unless the module has a specific product responsibility.

## Cross-Layer Contracts

Any type returned to React through Tauri must be documented in `.trellis/spec/shared/contracts.md` and serialized with stable field names.
