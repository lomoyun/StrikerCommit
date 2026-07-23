# Read-Only ADW Tool Registry

## Goal

Provide a production, per-run scoped ToolRegistry containing five bounded read-only ADW tools so the Agent Runtime can inspect repository and review data without arbitrary filesystem access or write capabilities.

## Tool Set

1. `get_repository_status`
2. `get_file_diff`
3. `get_review_session`
4. `get_turn_detail`
5. `build_context_pack`

## Requirements

- Construct a trusted `ToolScope` from application context: canonical repository path, database path, optional review session, and optional turn.
- Do not expose arbitrary repository-root arguments to the model.
- Require repository scope for repository status and file diff.
- Accept only repository-relative file paths and prevent traversal/symlink escape after canonicalization.
- Validate that review sessions and turns belong to the scoped repository/session before returning data.
- Reuse existing repository and storage services instead of duplicating Git or SQL access.
- Give every tool a stable snake_case name, description, JSON Schema, read-only safety level, timeout policy, and output budget.
- Return bounded model-readable text plus optional structured JSON.
- Mark truncation with a warning and preserve valid structured errors.
- Execute tools serially in the first Runtime.
- `build_context_pack` composes existing status/diff/session/turn evidence; it is not a new persistence model.
- Register no shell, write, commit, cleanup, or destructive tools.

## Acceptance Criteria

- [ ] All five tools are registered only when their required trusted scope exists.
- [ ] Repository status reuses `repository::status` and returns bounded output.
- [ ] File diff reuses `repository::diff` and rejects traversal/out-of-scope paths.
- [ ] Review-session and turn tools validate repository/session ownership.
- [ ] Context pack combines selected evidence under a total output budget.
- [ ] Invalid JSON arguments and schema violations return structured errors without panic.
- [ ] Tool failures can be returned as model-visible results.
- [ ] Output truncation is deterministic and signaled.
- [ ] Tests cover success, missing scope, invalid ownership, path escape, budgets, cancellation boundaries, and failures.

## Dependencies

- Uses Runtime tool contracts from `07-23-agent-runtime-unification`.
- Integration child must supply optional trusted Agent context before enabling these tools in production.

## Out of Scope

- Shell or arbitrary command execution.
- Writes, commits, cleanup actions, or user-confirmed mutations.
- Parallel execution.
- New database tables for context packs.
