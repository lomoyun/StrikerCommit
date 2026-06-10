# Backend Error Handling

Backend errors must be useful to users and safe to expose through Tauri IPC. ADW handles local files, Git repositories, cleanup candidates, and optional AI providers, so error boundaries must be explicit.

## Error Taxonomy

Define a shared backend error enum with product-level categories:

- `InvalidRepository`: selected path is not a usable Git repository.
- `RepositoryAccess`: permissions, lock files, or Git read failures.
- `DiffUnavailable`: binary file, too-large diff, or unsupported encoding.
- `Storage`: SQLite initialization, migration, or query failure.
- `AiProvider`: provider unavailable, missing key, timeout, or invalid response.
- `CleanupSafety`: delete/ignore action failed a path boundary or confirmation check.
- `Validation`: malformed command input.
- `Internal`: unexpected failure with a correlation id in logs.

## IPC Error Shape

Errors returned to the frontend should serialize to a stable shape:

```text
{
  code: string,
  message: string,
  recoverable: boolean,
  details?: string
}
```

Use concise user-facing messages. Put low-level details in logs, not in normal UI messages.

## Handling Rules

- Validate paths before opening repositories or deleting files.
- Convert third-party Git, SQLite, filesystem, and HTTP/provider errors at the boundary of each service.
- Prefer returning partial results plus warnings when safe. Example: repository status can load even if one binary diff is unavailable.
- AI failures must not block local summary or commit suggestion fallback.
- Cleanup delete operations must fail closed when the path is outside the selected repository or confirmation is missing.

## Anti-Patterns

- Returning raw `anyhow` or debug strings directly to React.
- Panicking for user input, missing config, invalid repositories, or provider failures.
- Treating AI provider errors as fatal for the whole workspace.
- Combining user-facing text and developer diagnostics in the same string.

## Verification

For each new backend service, add tests for at least one success path and one failure path. For cleanup and commit execution, include path/confirmation safety tests before enabling UI actions.
