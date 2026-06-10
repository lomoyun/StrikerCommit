# Session + Git Persistence Design

## Context

ADW currently persists tasks and task snapshots in `adw.sqlite` through `src-tauri/src/storage/migrations.rs` and `task_store.rs`.

The new session model should preserve the same backend ownership boundary:

- Rust owns SQLite persistence and repository facts.
- React owns transient UI decisions until persistence is explicitly added.
- Destructive Git operations remain preview/confirmation gated.

## Persistence Shape

Use SQLite tables for stable entities and JSON text columns for nested snapshots/checklists. This matches the existing `task_snapshots.change_stats` pattern while keeping queryable top-level fields.

## Proposed Tables

### `agent_sessions`

Immutable after completion except `status`, `ended_at`, and summary metadata.

```sql
CREATE TABLE agent_sessions (
  id TEXT PRIMARY KEY,
  task_id TEXT,
  title TEXT NOT NULL,
  prompt TEXT,
  agent_name TEXT NOT NULL,
  repository_path TEXT NOT NULL,
  branch_at_start TEXT NOT NULL,
  base_commit TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed', 'interrupted')),
  started_at TEXT NOT NULL,
  ended_at TEXT,
  FOREIGN KEY (task_id) REFERENCES tasks(id)
);
```

### `command_runs`

Append-only command history captured during or after a session.

```sql
CREATE TABLE command_runs (
  id TEXT PRIMARY KEY,
  agent_session_id TEXT NOT NULL,
  command TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('success', 'failed', 'skipped')),
  exit_code INTEGER,
  started_at TEXT,
  duration_ms INTEGER,
  output_summary TEXT,
  ordinal INTEGER NOT NULL,
  FOREIGN KEY (agent_session_id) REFERENCES agent_sessions(id)
);
```

### `git_snapshots`

Immutable repository facts at a point in time. Each ReviewSession should reference a before/current snapshot pair.

```sql
CREATE TABLE git_snapshots (
  id TEXT PRIMARY KEY,
  agent_session_id TEXT,
  repository_path TEXT NOT NULL,
  branch TEXT NOT NULL,
  head_commit TEXT NOT NULL,
  is_dirty INTEGER NOT NULL,
  changed_files_json TEXT NOT NULL,
  captured_at TEXT NOT NULL,
  purpose TEXT NOT NULL CHECK (purpose IN ('before', 'after', 'current')),
  FOREIGN KEY (agent_session_id) REFERENCES agent_sessions(id)
);
```

### `review_sessions`

Mutable workflow state connecting one agent session to Git facts.

```sql
CREATE TABLE review_sessions (
  id TEXT PRIMARY KEY,
  agent_session_id TEXT NOT NULL,
  before_snapshot_id TEXT NOT NULL,
  current_snapshot_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('reviewing', 'cleanup_needed', 'ready_to_commit', 'committed')),
  risk_assessment_json TEXT NOT NULL,
  commit_plan_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (agent_session_id) REFERENCES agent_sessions(id),
  FOREIGN KEY (before_snapshot_id) REFERENCES git_snapshots(id),
  FOREIGN KEY (current_snapshot_id) REFERENCES git_snapshots(id)
);
```

### `review_file_decisions`

Mutable per-file review decisions. This should be the main persisted state for UI review choices.

```sql
CREATE TABLE review_file_decisions (
  review_session_id TEXT NOT NULL,
  path TEXT NOT NULL,
  status TEXT NOT NULL,
  group_name TEXT NOT NULL,
  role TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('pending', 'keep', 'stage_candidate', 'ignore', 'delete_candidate', 'exclude_from_commit')),
  reason TEXT,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (review_session_id, path),
  FOREIGN KEY (review_session_id) REFERENCES review_sessions(id)
);
```

## Immutable vs Mutable Data

Immutable:

- `agent_sessions.started_at`
- `agent_sessions.base_commit`
- `git_snapshots.changed_files_json`
- `git_snapshots.head_commit`
- `command_runs`

Mutable:

- `agent_sessions.status`, `ended_at`
- `review_sessions.status`
- `review_sessions.current_snapshot_id`
- `review_sessions.risk_assessment_json`
- `review_sessions.commit_plan_json`
- `review_file_decisions.decision`, `reason`

## Snapshot Capture Flow

1. Session starts:
   - capture `agent_sessions`
   - capture `git_snapshots` with `purpose = 'before'`
2. Session finishes or user refreshes:
   - capture `git_snapshots` with `purpose = 'after'` or `current`
   - create/update `review_sessions`
   - create/update `review_file_decisions` from current ReviewSession builder
3. User changes review decisions:
   - update `review_file_decisions`
   - recalculate and persist `review_sessions.commit_plan_json`

## Stale Session Detection

A reopened ReviewSession is stale when any of these are true:

- current repository branch differs from `git_snapshots.branch`
- current head differs from `review_sessions.current_snapshot_id.head_commit`
- working tree changed after the latest snapshot
- changed file set differs from latest `git_snapshots.changed_files_json`

Recommended UI states:

- `fresh`: current Git facts match latest snapshot.
- `stale_dirty`: same branch/head but working tree changed.
- `stale_head_changed`: branch same but head changed.
- `stale_branch_changed`: branch changed.

On stale sessions, UI should allow refresh/re-snapshot before enabling real Git execution.

## Migration Strategy

Add migration version 2 in `migrations.rs`.

Rules:

- keep version 1 tables intact;
- create new tables with `IF NOT EXISTS`;
- insert `schema_migrations(version = 2)` after successful table creation;
- migration must be idempotent;
- tests must open the same database twice and verify both versions are present.

## Store Module Plan

Add `src-tauri/src/storage/session_store.rs` with thin operations:

- `create_agent_session`
- `append_command_run`
- `create_git_snapshot`
- `create_review_session`
- `update_review_decisions`
- `get_review_session`
- `list_review_sessions`

Keep command handlers thin under `src-tauri/src/commands/sessions.rs`.

## IPC Contract Plan

Add frontend/Rust contracts together when implementing:

- `CreateAgentSessionInput`
- `CreateGitSnapshotInput`
- `CreateReviewSessionInput`
- `UpdateReviewDecisionInput`
- `ReviewSessionDetails`
- `SessionStaleness`

No destructive Git write operation should be added in this persistence task.

## Test Plan

Rust storage tests:

- migrations version 1 -> 2 are idempotent;
- create agent session and list it;
- create before/current git snapshots and attach to review session;
- update review file decisions round-trip;
- stale detection returns expected state for branch/head/dirty mismatch.

Frontend tests:

- ReviewSession builder remains deterministic;
- persisted decision payload maps to UI decision state;
- stale status disables real Git execution when that feature exists.

## Rollback Concerns

- Adding tables is low-risk and backward compatible.
- Removing tables is not required for app rollback; older app versions can ignore unknown tables.
- If a migration partially fails, `schema_migrations` must not insert version 2.
- JSON payload schema changes should include a `schemaVersion` field inside `risk_assessment_json` and `commit_plan_json` before the first persisted implementation.
