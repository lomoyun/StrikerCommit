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

GitVisualization
  repository_path
  current_branch
  head_commit
  upstream_branch?
  ahead
  behind
  is_dirty
  branches[]
  lanes[]
  recent_commits[]
  warnings[]

GitBranchLog
  branch_name
  commits[]
  warnings[]

GitBranchRef
  name
  short_commit
  is_current
  is_remote
  upstream?
  color_index

GitLane
  id
  title
  kind: task | related | debug | temp | untracked
  file_count
  additions
  deletions
  files[]

GitVisualFile
  path
  status
  index_state
  worktree_state
  additions
  deletions
  is_binary
  lane_id

GitCommitNode
  hash
  short_hash
  parent_hashes[]
  subject
  author
  timestamp
  refs[]
  branch_refs[]
  color_index
  is_head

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

Message
  role
  content

ChatRequest
  messages[]
  model?

ChatStreamEvent (tagged union, tag = "kind")
  delta { text }
  usage { input_tokens, output_tokens }
  done { full_text }
  error { code, message, recoverable }
  canceled

ChatSessionRow
  id
  title
  created_at
  updated_at

ChatMessageRow
  role
  content
  sequence

ChatOutcome (internal to backend; does NOT cross the IPC boundary)
  done { full_text }
  canceled { partial }
  error

CreateManualReviewSessionInput
  repository_path
  title
  prompt?

CodexSessionSummary
  id
  title
  repository_path
  started_at
  updated_at
  originator?
  model_provider?
  cli_version?
  turn_count

RefreshReviewSessionInput
  review_session_id

ReviewSessionSummary
  id
  title
  status
  agent_name
  agent_source
  repository_path
  branch
  head_commit
  is_dirty
  file_count
  additions
  deletions
  turn_count
  updated_at

ReviewSessionLoadTier
  fast | shell | deep

ReviewSessionInsightScopeKind
  session | turn | file | workingTree

TurnCommand
  command
  status: success | failed | unknown
  exit_code?
  output_summary?

TurnFileChange
  path
  status
  additions
  deletions
  reason?
  diff_snapshot?

TurnDiffSnapshot
  source
  captured_at
  diff?
  warning?

SessionTurn
  id
  session_id
  index
  user_message_summary
  assistant_message_summary
  started_at
  ended_at?
  commands[]
  changed_files[]
  transcript[]
  events[]
  event_counts
  analysis_snapshot?
  status: planned | edited | tested | failed | completed

SessionTurnShell
  id
  session_id
  index
  user_message_summary
  assistant_message_summary
  started_at
  ended_at?
  changed_files[]
  event_counts
  status: planned | edited | tested | failed | completed

TurnTranscriptEntry
  role
  summary
  excerpt
  redacted
  timestamp?

TurnEventKind
  userInput | contextInjection | systemPrompt | developerPrompt | agentMessage | toolCall | toolResult | reasoningSummary | rawTranscript

TurnEvent
  kind
  source
  title
  summary
  excerpt
  redacted
  timestamp?

TurnEventCounts
  userInput
  contextInjection
  systemPrompt
  developerPrompt
  agentMessage
  toolCall
  toolResult
  reasoningSummary
  rawTranscript

TurnAnalysisSnapshot
  source
  generated_at
  risk_score
  risk_reasons[]
  suggested_verification[]
  commit_type
  commit_message
  included_files[]
  excluded_files[]
  warnings[]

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
  turns[]

ReviewSessionShell
  id
  status
  created_at
  updated_at
  agent_session_id
  title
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
  turns[]: SessionTurnShell

ReviewSessionTurnDetail
  session_id
  turn

ReviewSessionFileDiff
  session_id
  turn_id?
  path
  diff

ReviewSessionInsightScope
  kind: session | turn | file | workingTree
  session_id?
  turn_id?
  file_path?

ReviewSessionInsight
  scope
  summary
  key_changes[]
  impact_areas[]
  risk_level: low | medium | high | critical
  risks[]
  suggested_verification[]
  commit_message?
  prompt?
  warnings[]

ReviewSessionShellResult
  load_tier: shell
  shell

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
- `list_review_session_turns(review_session_id: string) -> SessionTurn[]`
- `get_review_session_turn(review_session_id: string, turn_id: string) -> SessionTurn`

### 3. Contracts

- Repository paths are validated through existing Git repository status loading.
- Timestamps use the same epoch-seconds UTC string convention as existing task storage.
- `changed_files` stores `FileChange[]` metadata only; raw diff hunks are not persisted in this contract.
- `turns` stores interaction-level summaries, commands, file attribution metadata, and optional bounded `TurnDiffSnapshot` records.
- `TurnDiffSnapshot.diff` uses the same `FileDiff` shape and existing backend size/binary guards. It may be absent with `warning` when the turn changed too many files or the diff could not be read.
- `get_review_session` returns lightweight turn records by default: transcript is empty and `TurnFileChange.diff_snapshot` is absent. The UI must call `get_review_session_turn` when the user opens a specific turn that needs full transcript or diff snapshot data.
- `TurnAnalysisSnapshot` is a deterministic local-rules preview for the turn scope. It is not a commit execution request and must not trigger cleanup or git commit side effects.
- Raw transcript content is not persisted in this MVP contract. Codex imports may store bounded, redacted `TurnTranscriptEntry` excerpts for review, with `redacted = true` when sensitive-looking content is removed.
- `risk_assessment_json` and `commit_plan_json` are reserved JSON metadata and must include schema detail before richer persisted plans are introduced.

### 3.1 Progressive Loading Tiers

Session loading is split into explicit tiers:

- `fast`: `ReviewSessionSummary` only. Used by Overview, Session list, top metrics, and relationship overview.
- `shell`: `ReviewSessionShell`. Used by Session header, Turn timeline, and file list. It includes snapshots, review file decisions, and `SessionTurnShell[]`, but excludes full transcript, full Turn events, long prompt text, and full diff snapshots. Shell turns may expose `event_counts` so the UI can show prompt/tool/context availability without loading deep text.
- `deep`: `ReviewSessionTurnDetail`, `ReviewSessionFileDiff`, and `ReviewSessionInsight`. Loaded only for the selected Turn, selected file, expanded Prompt, or active insight scope. Deep Turn detail may include bounded, redacted `TurnEvent[]` entries for user input, context injection, prompt-like input, agent messages, tool calls/results, and可审计推理摘要. It must not expose hidden chain-of-thought.

During migration, `get_review_session` remains a compatibility detail endpoint. New UI work should prefer shell/deep-specific contracts once commands are available. If shell-specific commands are unavailable, the frontend may fall back to `get_review_session`, but must treat it as a degraded compatibility path and keep panel loading states scoped.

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

## Codex Session Adapter Contract

Dashboard can import a local Codex development session into the same Review Session model used by manual activities.

### 1. Scope / Trigger

- Trigger: the UI calls `import_latest_codex_session` for the selected repository path.
- The backend scans the local Codex session directory read-only, finds sessions whose `cwd` or `workspace_roots` match the selected repository, reads current Git status, then creates an `agent_sessions` row with `agent_source = codex`.
- The adapter must not read or return Codex `auth.json`, provider credentials, or full transcript content in the MVP.

### 2. Signatures

- `list_codex_sessions(repository_path: string) -> CodexSessionSummary[]`
- `import_latest_codex_session(repository_path: string) -> ManualReviewSessionResult`

### 3. Contracts

- Repository paths are matched with normalized path strings; the backend owns matching logic.
- `CodexSessionSummary` contains metadata only: id, title, repository path, timestamps, originator/model/CLI metadata, and turn count.
- Imported sessions reuse the existing review session output shape so the frontend renders them through `ReviewSessionSummary` and `ReviewSessionDetails`.
- Codex import may parse session turns from local JSONL files, but must only return summaries, command metadata, and touched file paths. It must not return credentials or full raw transcripts.

### 4. Validation & Error Matrix

- Empty repository path -> `Validation`.
- No matching Codex session -> recoverable `Validation`.
- Unreadable `.codex/sessions` directory or JSONL file -> `RepositoryAccess` or `Validation`.
- Invalid Git repository or unreadable selected path -> repository error from `get_repository_status`.

### 5. Good/Base/Bad Cases

- Good: user opens a Git project previously worked on with Codex and imports the latest session into Activities.
- Base: no matching session exists; the UI shows a recoverable error and manual Activity remains available.
- Bad: adapter reads Codex credentials or raw transcript by default.

### 6. Tests Required

- Path matching covers child `cwd` and exact `workspace_roots`.
- Import creates a review session with `agent_source = codex`.

## Git Visualization Contract

ADW Git Board is a read-only repository visualization surface. It helps the UI present IDEA-style file status clarity and GitButler-style virtual work lanes without mutating Git state.

### 1. Scope / Trigger

- Trigger: the UI calls `get_git_visualization` when a repository is opened or refreshed.
- The backend reads Git branch/status/diff/log facts and returns a derived `GitVisualization`.
- The frontend may select files from Git Board and reuse existing diff loading, but must not execute stage, commit, push, checkout, branch creation, or worktree changes through this contract.

### 2. Signatures

- `get_git_visualization(repository_path: string) -> GitVisualization`
- `get_git_branch_log(repository_path: string, branch_name: string) -> GitBranchLog`

### 3. Contracts

- `GitVisualization` uses repo-relative paths for files, matching `FileChange.path`.
- `GitVisualFile.status` uses the same `FileChangeStatus` enum as repository status.
- `index_state` and `worktree_state` are display labels derived from Git porcelain status and are not command inputs.
- `lanes` are virtual ADW groups only; they must not imply real Git branches or worktrees.
- `branches` includes local and remote branch refs used by the UI legend.
- `recent_commits` is retained for compatibility and demo data; live branch history is loaded on demand through `get_git_branch_log`.
- `GitBranchLog.commits` is a bounded `--topo-order` history for the selected branch line.
- `GitCommitNode.parent_hashes`, `branch_refs`, and `color_index` support read-only branch graph rendering.

### 4. Validation & Error Matrix

- Empty or non-existent repository path -> repository validation/access error.
- Git command failure -> `RepositoryAccess`.
- Missing upstream -> `upstream_branch = null`, `ahead = 0`, `behind = 0`.
- Clean tree -> `is_dirty = false`, lanes may contain only empty/default lanes.

### 5. Tests Required

- Branch header parsing covers upstream plus ahead/behind.
- Porcelain file parsing preserves index/worktree state and status.
- Untracked files are assigned to the untracked lane.
- Commit refs mark `is_head` when `HEAD` is present.
- Branch refs parse current/local/remote/upstream metadata.

## Chat Harness Contract

The agent interaction region runs an in-process LLM harness. The backend owns the streaming protocol; the frontend binds a `tauri::ipc::Channel` callback to receive events.

### 1. Scope / Trigger

- Trigger: the UI calls `start_chat` with a `ChatRequest`. The command streams `ChatStreamEvent`s to the supplied `on_event` channel until the stream completes, is cancelled, or errors.
- The backend selects the streamer via `ADW_LLM_API_KEY` (PR4). When the key is set, `OpenAiStreamer` (async-openai, OpenAI-compatible) is used; when no key is configured, the `MockStreamer` is used so local-first behavior holds without network access. `ADW_LLM_BASE_URL` (defaults to `https://api.openai.com/v1`) and `ADW_LLM_MODEL` (defaults to `gpt-4o-mini`) tune the OpenAI-compatible endpoint (DeepSeek / vLLM / Ollama / etc.).
- `cancel_chat(generation_id)` signals the `CancellationToken` stored in shared state; the running stream observes it via `tokio::select!` and emits `ChatStreamEvent::Canceled`.
- The harness coexists with the synchronous `SummaryProvider` / `CommitProvider` traits; it does not replace them. Tool-call loops and ADW capability integration are out of scope for the MVP.

### 2. Signatures

- `start_chat(req: ChatRequest, on_event: Channel<ChatStreamEvent>) -> generation_id: String`
- `cancel_chat(generation_id: String) -> ()`
- `list_chat_sessions() -> ChatSessionRow[]`
- `get_chat_session(session_id: String) -> ChatMessageRow[]`

### 3. Contracts

- `Message.role` is a free-form string for MVP ("user" / "assistant" / "system").
- `ChatRequest.model` is optional; callers may rely on the provider default.
- `ChatStreamEvent` is a tagged union with `tag = "kind"` and camelCase field names, matching the `AppError` serialization convention.
- `ChatStreamEvent.error` mirrors `AppError` (`code`, `message`, `recoverable`). Recoverable provider failures (missing key, network drop, mid-stream interruption) arrive as `Error` events on the channel, not as the command `Result`. The command `Result` only signals whether the streaming session was established.
- `ChatStreamEvent.done.full_text` is the accumulated assistant reply; the service layer also accumulates deltas independently so it can persist partial text after `Canceled`.
- `generation_id` is allocated by a monotonic counter (no `Date::now()`, no `uuid`) and used as the cancellation registry key.
- `ChatSessionRow` and `ChatMessageRow` are the persisted history shapes (PR3). `ChatSessionRow` orders by `updated_at DESC, created_at DESC`; `ChatMessageRow` orders by `sequence ASC`. Both serialize with camelCase field names.

### 3.1 Persistence (PR3)

- `start_chat` creates a `chat_sessions` row up front and persists the finished turn (user prompt + assistant reply) when the stream finishes with a non-empty assistant reply (`Done` with text, or `Canceled` with a partial). `Error` outcomes and empty-stream cancels leave the assistant text empty, so the turn is skipped — no dangling half-row in history. The user prompt and assistant reply always land as a pair.
- `run_chat` returns a `ChatOutcome` (`Done { full_text }` / `Canceled { partial }` / `Error`) so the command layer decides persistence precisely. An `Error` outcome is never persisted even when some deltas arrived before the error (the trellis-check PR3 concern); `Done`/`Canceled` persist only when the assistant text is non-empty. `ChatOutcome` is internal to the backend and does not cross the IPC boundary.
- The `session_id` is allocated internally and not yet returned to the frontend (PR2 keeps returning `generation_id` for cancellation). A future frontend can list sessions via `list_chat_sessions` and resume history via `get_chat_session`.
- `run_chat` itself is persistence-free; the command layer calls `service::persist_turn` after the stream returns. Best-effort: a persistence failure does not turn a successful stream into a command error.
- `get_chat_session` returns an empty vec for an unknown session id so the UI can render an empty history without special-casing missing rows.

### 4. Validation & Error Matrix

- Missing `ADW_LLM_API_KEY` -> automatic `MockStreamer` (no error, local-first).
- Invalid or rejected `ADW_LLM_API_KEY`, network drop, or provider HTTP failure (PR4) -> `ChatStreamEvent::Error { code: "AiProviderFailed" | "AiProviderUnavailable" | "AiProviderTimeout", recoverable: true }`. The `OpenAiStreamer` maps `async_openai::error::OpenAIError` reqwest timeouts to `AiProviderTimeout`, API errors and invalid arguments to `AiProviderFailed`, and other stream failures to `AiProviderFailed`.
- Unknown `ChatRequest` message role (PR4) -> stream build fails with `LlmError::Failed` and is forwarded as a `ChatStreamEvent::Error` on the channel.
- User requests cancellation -> `ChatStreamEvent::Canceled`, command returns `Ok(generation_id)`.
- Webview gone (`Channel::send` fails) -> events are dropped silently; the stream is still drained so the provider task observes backpressure and exits.

### 5. Good/Base/Bad Cases

- Good: user sends a message, receives `delta` -> `delta` -> `usage` -> `done`, generation id returned for cancellation.
- Base: no API key configured; `MockStreamer` produces a deterministic reply and the channel terminates cleanly.
- Bad: provider errors mid-stream; the `Error` event is forwarded and the command still returns `Ok(generation_id)` so the frontend can show recovery UI.

### 6. Tests Required

- Mock streamer yields the expected delta sequence then `Done`.
- Cancellation stops the stream before `Done` and emits `Canceled`.
- Provider errors map to recoverable `Error` events.
- `run_chat` forwards every event to the `Channel` and accumulates the full text.
- (PR3) Migration version 6 is idempotent and records the `chat_sessions` / `chat_messages` tables.
- (PR3) `create_session` / `list_sessions` / `append_message` / `list_messages` round-trip; unknown session ids are rejected (append) or yield empty (list messages).
- (PR3) `persist_turn` + `resume_session` replay a turn in order; sequences are monotonic across turns.
- (PR4) `OpenAiStreamer::from_env` returns `None` without `ADW_LLM_API_KEY` and `Some` with it; `select_streamer` falls back to `MockStreamer` without the key. (No live network calls in tests.)
- (PR4) `OpenAiStreamer` rejects an unknown `Message.role` at stream-build time with `LlmError::Failed`.
- (PR4) `run_chat` returns `ChatOutcome::Error` when the streamer fails after emitting some deltas, so the command layer skips persistence in that case.

### 7. Wrong vs Correct

#### Wrong

Returning provider failures as the command `Result<T, AppError>`, which the frontend cannot receive once the stream has started.

#### Correct

Stream errors ride the channel as `ChatStreamEvent::Error`; the command `Result` only signals session establishment.

## Change Discipline

When changing a shared model:

1. Update this file first or in the same patch.
2. Update Rust model and TypeScript type together.
3. Update test fixtures or component examples.
4. Verify both frontend typecheck and backend tests/build when available.
