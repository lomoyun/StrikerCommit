# Shared Contract Guidelines

ADW is a Tauri app: Rust owns core behavior and React owns interaction. Shared contracts keep IPC payloads, UI state, and persisted data aligned.

## Contract Ownership

- Rust is the source of truth for repository analysis, task storage, cleanup analysis, and commit suggestion payloads.
- TypeScript mirrors Rust payloads for compile-time UI safety.
- Any IPC payload change must update both backend models and frontend contract types in the same task.
- Do not introduce a field only on one side of the Tauri boundary.

## Core MVP Models

The MVP should stabilize these model families early:

```text
AppHealth
  appName
  version
  runtime

RepositoryStatus
  path
  branch
  head
  is_dirty
  scan_started_at
  scan_duration_ms
  changes[]
  warnings[]

FileChange
  path
  status: modified | added | deleted | untracked | renamed
  is_binary
  additions
  deletions

FileDiff
  path
  kind: text | binary | too_large | unavailable
  hunks[]
  warning?

Task
  id
  title
  status: active | archived
  created_at
  updated_at
  archived_at?

CreateTaskInput
  title

TaskSnapshot
  task_id
  repository_path
  branch
  prompt?
  summary?
  change_stats
  created_at

ChangeStats
  changed_files
  additions
  deletions

CreateTaskSnapshotInput
  task_id
  repository_path
  branch
  prompt?
  summary?
  change_stats

GenerateSummaryInput
  repository_path

SummaryResult
  mode: ai | rules
  main_changes[]
  possible_impact[]
  suggested_verification[]
  warnings[]

AnalyzeCleanupInput
  repository_path

CleanupSuggestion
  path
  category: debug | temp | cache | log | build_artifact | untracked | other
  action: commit | review | delete | ignore
  reason
  requires_confirmation

CommitSuggestion
  type
  message
  body?
  split_suggestions[]
  confidence
  warnings[]

GenerateCommitSuggestionInput
  repository_path

CreateManualReviewSessionInput
  repository_path
  title
  prompt?

RefreshReviewSessionInput
  review_session_id

ReviewSessionSummary
  id
  title
  status
  repository_path
  branch
  head_commit
  is_dirty
  file_count
  additions
  deletions
  updated_at

ReviewSessionDetails
  id
  status
  created_at
  updated_at
  agent_session_id
  title
  prompt?
  agent_name
  agent_source
  repository_path
  branch_at_start
  base_commit
  agent_status
  started_at
  ended_at?
  before_snapshot
  current_snapshot
  review_files[]

GitSnapshotRecord
  id
  repository_path
  branch
  head_commit
  is_dirty
  changed_files[]
  captured_at

ReviewFileDecisionRecord
  path
  status
  group_name
  role
  decision
  reason?
  updated_at

AppError
  code
  message
  recoverable
  details?
```

## Serialization Rules

- Use `camelCase` across the IPC boundary.
- Timestamps must use a consistent UTC representation.
- Paths sent to the UI should include repo-relative display paths when possible.
- Large diffs should be paginated, truncated with warnings, or represented by metadata. Do not assume every diff can be loaded fully.

## Destructive Action Contracts

Cleanup delete and real commit execution require explicit command shapes:

```text
DeleteCleanupCandidate
  repository_path
  candidate_path
  confirmation_token

ExecuteCommit
  repository_path
  message
  files[]
  confirmation_token
```

The backend must reject destructive commands without a valid confirmation token or equivalent explicit confirmation input. The frontend must present a preview before calling these commands.

## AI Degradation Contract

AI-enhanced features must expose fallback mode:

- `SummaryResult.mode = rules` when provider is unavailable.
- `CommitSuggestion.warnings` explains when AI was skipped or failed.
- Provider errors should not invalidate local Git status, cleanup suggestions, or task timeline.

## Manual Review Session Contract

Dashboard-managed sessions are created explicitly by the user, not implicitly by an external agent runtime.

### 1. Scope / Trigger

- Trigger: `start_manual_review_session` is called from the UI for a selected repository path.
- The backend reads Git status, creates an `agent_sessions` row with `agent_source = manual`, captures a `before` `git_snapshots` row, and creates a `review_sessions` row.
- `refresh_review_session` captures a new `current` snapshot and updates review file decisions while preserving existing decisions for unchanged paths.

### 2. Signatures

- `start_manual_review_session(input: CreateManualReviewSessionInput) -> ManualReviewSessionResult`
- `refresh_review_session(input: RefreshReviewSessionInput) -> ManualReviewSessionResult`
- `list_review_sessions(repository_path?: string) -> ReviewSessionSummary[]`
- `get_review_session(review_session_id: string) -> ManualReviewSessionResult`

### 3. Contracts

- Repository paths are validated through existing Git repository status loading.
- Timestamps use the same epoch-seconds UTC string convention as existing task storage.
- `changed_files` stores `FileChange[]` metadata only; raw diff hunks are not persisted in this contract.
- `risk_assessment_json` and `commit_plan_json` are reserved JSON metadata and must include schema detail before richer persisted plans are introduced.

### 4. Validation & Error Matrix

- Empty repository path or title -> `Validation`.
- Unknown review session id -> storage-layer not found failure.
- Invalid Git repository or unreadable path -> repository error from `get_repository_status`.
- SQLite migration/query failure -> `Storage`.

### 5. Good/Base/Bad Cases

- Good: user opens a Git project, clicks New Activity, then refreshes after an external agent changes files.
- Base: user creates a session when the tree is clean; snapshot persists with `is_dirty = false`.
- Bad: user creates a session for a non-Git folder; no session rows should be inserted.

### 6. Tests Required

- Migration version 2 is idempotent.
- Manual session create/list/detail round-trip persists before/current snapshots.
- Refresh creates a current snapshot and updates review file decision metadata.

### 7. Wrong vs Correct

#### Wrong

Persisting UI-only demo Activity cards without capturing Git facts.

#### Correct

Capture Git status in Rust, persist snapshot metadata, and let the UI render Activities from `ReviewSessionSummary`.

## Change Discipline

When changing a shared model:

1. Update this file first or in the same patch.
2. Update Rust model and TypeScript type together.
3. Update test fixtures or component examples.
4. Verify both frontend typecheck and backend tests/build when available.
