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

AgentContext
  repository_path?
  review_session_id?
  turn_id?

ChatRequest
  messages[]
  model?
  agent_context?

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

## Commit Planning Terminology Contract

- Deterministic local rules produce the base `Commit Plan`.
- A `Commit Plan` contains zero or more `Commit Proposal` items plus excluded files and review checks.
- `CommitSuggestion` is the legacy IPC payload used as optional `AI Enhancement`; it may refine copy or splitting hints but is not the plan's factual source of truth.
- File inclusion, exclusion, message edits, and final command execution remain explicit user decisions.
- `Commit Proposal` is never presented as a real Git commit. A proposal may only become known attribution after a real commit is recorded.

### Deterministic Commit Plan IPC

#### 1. Scope / Trigger

- Trigger: Commit Prep needs a base plan from reviewed file facts, Turn attribution, decisions, and risk.
- Rust owns deterministic grouping, exclusion, confidence, stable plan ids, and review checks. The command does not read provider configuration, call AI, stage files, or execute Git.

#### 2. Signatures

- `generate_commit_plan(input: GenerateCommitPlanInput) -> Result<CommitPlan, AppError>`

#### 3. Contracts

- `GenerateCommitPlanInput` contains reviewed file facts (`path/status/group/role/decision`), Turn-to-file attribution, and the deterministic risk level.
- `CommitPlan` contains a stable `id`, numeric `version`, ordered `proposals`, ordered `excludedFiles`, and `reviewChecks`.
- Each proposal contains raw repo-relative file arguments, message, type, reason, source Turn ids, evidence level, and confidence. Command serialization happens at one reviewed UI boundary.
- Base-plan evidence is only `Captured` or `Scanned`. `Assigned` belongs to unsaved user adjustments; `Inferred` belongs to optional enhancement output.
- Desktop success renders the Rust response. Browser preview or recoverable IPC failure may use the compatible TypeScript rule builder and must disclose that fallback.
- Legacy `CommitSuggestion` is displayed separately and must never enter `GenerateCommitPlanInput` or silently change proposal membership.

```text
GenerateCommitPlanInput
  files[] { path, status, group, role, decision }
  turns[] { id, changedFiles[] }
  riskLevel: low | medium | high

CommitPlan
  id
  version
  proposals[] {
    id, type, message, files[], reason,
    sourceTurnIds[], evidenceLevel, confidence
  }
  excludedFiles[] { path, reason, sourceTurnIds[], evidenceLevel }
  reviewChecks[] { id, status, reason }
```

#### 4. Validation & Error Matrix

- Any empty or whitespace-only file path -> recoverable `Validation`; no plan returned.
- High-risk scope -> valid plan with lowered proposal confidence and a warning review check.
- Untracked, ignored, cleanup-candidate, explicitly excluded, debug, or temporary file -> fail closed into `excludedFiles`.
- Missing AI provider or API key -> no effect on the base command; no provider access occurs.
- Tauri unavailable or recoverable command failure -> keep the TypeScript fallback plan, disclose fallback source, and surface an actionable error.

#### 5. Good / Base / Bad Cases

- Good: captured Turn attribution plus reviewed core/test files produces stable ordered proposals with `Captured` evidence.
- Base: no eligible files produces an empty proposal list and warning review check without executing side effects.
- Bad: a `CommitSuggestion.message` is passed as base input or changes proposal groups; reject this design and keep it as a separate `Inferred` enhancement.

#### 6. Tests Required

- Same input twice -> full `CommitPlan` equality, including stable id and proposal order.
- High risk -> `Low` confidence and `risk-isolation` warning.
- Untracked and review-blocked files -> excluded with reasons.
- Spaces, quotes, and backslashes -> raw paths preserved in proposal file arguments; UI serializer escapes copied command text.
- Empty path -> `Validation`.
- Serde output -> camelCase fields plus `type`, `captured`, `excludedFiles`, and `reviewChecks`.
- Frontend contract mapping -> no `fallbackMessage` or AI field.

#### 7. Wrong vs Correct

Wrong:

```typescript
buildCommitPlanDraft({ files, turns, fallbackMessage: aiSuggestion.message });
```

Correct:

```typescript
const input = commitPlanInput(files, turns, riskLevel);
const basePlan = await generateCommitPlan(input);
const enhancement = aiSuggestion; // displayed separately as Inferred
```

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

The Agent interaction region exposes a stable five-event Tauri IPC surface while the backend runs one provider-neutral async Agent Runtime.

### 1. Signatures

- `start_chat(req: ChatRequest, on_event: Channel<ChatStreamEvent>) -> generation_id: String`
- `cancel_chat(generation_id: String) -> ()`
- `list_chat_sessions() -> ChatSessionRow[]`
- `get_chat_session(session_id: String) -> ChatMessageRow[]`

### 2. Request Contract

- Rust uses `ChatRequest { messages, model?, agent_context? }` and `AgentContextInput { repository_path?, review_session_id?, turn_id? }`. `rename_all = "camelCase"` produces TypeScript `agentContext`, `repositoryPath`, `reviewSessionId`, and `turnId`.
- TypeScript mirrors these as `ChatRequest` and `AgentContext` in `src/types/contracts.ts`. All Agent-context fields are optional; existing callers that send only `messages` remain valid.
- `V2Workbench` supplies the selected application repository/session/turn context. The model never supplies these scope identifiers as tool arguments.
- The final request message must be a user turn. Prior system/developer messages become instructions; prior user/assistant messages remain ordered provider-neutral conversation history.

### 3. Event Contract

`ChatStreamEvent` remains a tagged union with `kind` and camelCase fields:

- `delta { text }`
- `usage { inputTokens, outputTokens }`
- `done { fullText }`
- `error { code, message, recoverable }`
- `canceled`

No tool-call, tool-result, or internal model event may cross this IPC contract. The Runtime aggregates usage across steps and emits it once, then emits exactly one terminal event (`done`, `error`, or `canceled`).

### 4. Runtime And Cancellation

- `ADW_LLM_API_KEY` selects the OpenAI-compatible `ModelProvider`; its absence selects deterministic `MockStreamer`. `ADW_LLM_BASE_URL` and `ADW_LLM_MODEL` configure compatible endpoints.
- `start_chat` returns the generation id immediately after spawning the bounded Runtime task. That task owns the channel, provider, scoped registry, and token clone, then removes the registry entry on every terminal outcome.
- `cancel_chat` cancels the registered token. Runtime observes it during model streaming and before each serial tool execution.
- Runtime/tool/provider failures after establishment ride the channel as compatibility `error` events. Application-boundary request/scope construction failures may reject the command before a stream is established.

### 5. Scoped Tools

- No Agent context means an empty registry and text-only chat.
- Agent context is converted to a canonical `ToolScope` at the Tauri boundary. Only definitions valid for repository/session/turn scope are exposed.
- The first registry contains only five read-only tools: repository status, file diff, review session, turn detail, and context pack.
- Tool calls/results remain backend Runtime history; they are neither frontend events nor persisted chat rows.

### 6. Persistence

- The command persists non-empty `Done` text and non-empty `Canceled` partial text as a user/assistant pair. `Error` and empty assistant output are skipped.
- `ChatOutcome` is backend-internal and determines this policy; it never crosses IPC.
- Persistence remains best-effort and outside the Runtime hot path. `get_chat_session` returns an empty list for an unknown session.

### 7. Validation And Tests

- Missing API key -> Mock fallback, not an error.
- Unknown roles/provider failures/timeouts/loop limits/unsupported tools/confirmation/tool failures -> deterministic compatibility error codes.
- Cancellation -> one `canceled`, no subsequent tool execution.
- Tests cover optional Agent-context camelCase compatibility, Mock and model-tool-model service paths, one terminal event, usage aggregation, scoped registry ownership/path validation, persistence outcomes, and provider protocol normalization.
- Every shared-contract change updates Rust and TypeScript together and runs backend tests plus frontend type-check/lint.
## Change Discipline

When changing a shared model:

1. Update this file first or in the same patch.
2. Update Rust model and TypeScript type together.
3. Update test fixtures or component examples.
4. Verify both frontend typecheck and backend tests/build when available.
