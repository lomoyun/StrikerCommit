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

## Change Discipline

When changing a shared model:

1. Update this file first or in the same patch.
2. Update Rust model and TypeScript type together.
3. Update test fixtures or component examples.
4. Verify both frontend typecheck and backend tests/build when available.
