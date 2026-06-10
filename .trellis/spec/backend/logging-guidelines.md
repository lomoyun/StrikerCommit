# Backend Logging Guidelines

Logs support local debugging and performance analysis. They must not leak repository contents, prompts, API keys, or secrets.

## Events To Log

Log structured events for:

- Repository open/start/end with path hash or display-safe path.
- Git status and diff scan duration.
- Task create/archive and snapshot write.
- Cleanup analysis counts by category and suggested action.
- AI provider call start/end, provider name, duration, and failure category.
- Commit suggestion generation and real commit execution attempts.
- SQLite migration version and failure category.

## Log Levels

- `debug`: detailed local diagnostics during development, never secrets or full file contents.
- `info`: successful major workflow events and performance measurements.
- `warn`: recoverable failures, partial analysis, unavailable AI provider, skipped binary diff.
- `error`: failed command, storage corruption risk, failed cleanup safety check, failed commit execution.

## Sensitive Data Rules

Never log:

- API keys, tokens, provider credentials, environment values.
- Full prompts or AI responses unless the user explicitly exports a debug bundle.
- Full file contents or full diffs.
- Personal paths when a hashed or repo-relative path is enough.

## Performance Logs

Any change touching Git scanning or diff generation should emit or preserve timing data for:

- repository status scan duration,
- file count scanned,
- changed file count,
- diff generation duration.

The product target from docs is 10000+ file projects with diff analysis under 3 seconds. If a change cannot meet that target yet, record the measured baseline in the task notes.
