# Read-Only ADW Tool Registry — Design

## Scoped Registry

Create one registry per Agent run:

```rust
struct ToolScope {
    repository_path: Option<PathBuf>,
    database_path: PathBuf,
    review_session_id: Option<String>,
    turn_id: Option<String>,
}
```

The command/application layer establishes scope. Model tool arguments contain only operation-specific selectors, never an unrestricted repository root or database path.

## Tool Behavior

### get_repository_status

No repository argument. Loads the scoped repository through the existing status service and returns branch/change summaries with structured data.

### get_file_diff

Accepts a relative `file_path`. Join/canonicalize against the scoped repository and reject traversal, absolute paths, and symlink escape before calling the existing diff service.

### get_review_session

Uses the scoped or explicitly selected session ID only after verifying that its repository matches the canonical scoped repository.

### get_turn_detail

Loads a turn under the validated review session. Rejects cross-session/cross-repository IDs.

### build_context_pack

Accepts bounded selectors for which existing evidence to include. Composes status, selected diffs, review shell/detail, and turn evidence under per-section and total budgets. It does not persist a new entity.

## Result Contract

Each execution returns:

- call/tool identity
- success/error/confirmation status
- bounded model-readable content
- optional serialized structured payload
- optional warning, including truncation

Schema validation occurs before service calls. Service failures are normalized without exposing secrets or unsafe absolute paths.

## Safety

All definitions are `ReadOnly`. Runtime still rejects confirmation/destructive safety classes. Synchronous Git/SQLite work should run in a blocking-safe boundary when invoked by the asynchronous Runtime.

## Rollback

The registry can return no definitions when trusted context is absent. Individual tools can be disabled without affecting text-only chat or provider protocol support.
