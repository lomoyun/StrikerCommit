# Backend Quality Guidelines

Backend code must protect user repositories. Prefer explicit, testable services over hidden side effects.

## Required Patterns

- Keep command handlers thin: validate input, call a service, map output/error.
- Use typed models for all IPC payloads.
- Keep AI optional. Provide deterministic local fallback for summary and commit suggestion.
- Use `PathBuf` and canonicalization for filesystem operations.
- Validate repository boundaries before cleanup actions, ignore writes, or commit execution.
- Measure Git status/diff changes against the MVP performance target.

## Testing Requirements

Use the risk level to choose tests:

- Git status/diff: fixture repository tests or integration tests.
- Storage: temporary SQLite database tests.
- Cleanup: rule tests plus boundary safety tests.
- AI provider: mocked provider tests and fallback tests.
- Commit execution: tests for preview generation and confirmation gating before real commit support.

## Function And File Size

Follow the project hard limits from `AGENTS.md`:

- function <= 50 lines,
- file <= 300 lines,
- nesting <= 3,
- positional parameters <= 3,
- cyclomatic complexity <= 10,
- no magic numbers.

If a backend service exceeds these limits, split by product responsibility, not by arbitrary helper buckets.

## Forbidden Patterns

- Auto-deleting files from cleanup analysis.
- Running `git commit` without a separate preview and explicit confirmation.
- Blocking the UI thread with long synchronous repository scans.
- Hard-coding platform-specific path separators or home directories.
- Relying on network-only AI behavior for required MVP workflows.
- Swallowing errors and returning empty results without warnings.

## Review Checklist

- Does the change preserve local-first behavior?
- Does it fail safely for invalid repositories and permission errors?
- Are IPC payloads stable and typed?
- Are destructive actions confirmation-gated?
- Are secrets and file contents excluded from logs?
- Is there a deterministic fallback when AI is unavailable?
