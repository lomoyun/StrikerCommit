# Manual Activity Session Persistence

## Goal

Implement the first persistence slice that lets ADW act as an agent-work dashboard: a user can start a manual Activity for the selected project, the backend captures Git state as snapshots, and the UI can list persisted review sessions instead of relying only on in-memory/demo-derived activity data.

## What I Already Know

- The product is a management dashboard, not the agent runtime itself.
- Git facts can be read directly from the selected repository path.
- Agent session facts need a source; the MVP source is manual user action (`New Activity` / `Start Review`).
- Prior design exists in `.trellis/tasks/archive/2026-06/06-10-session-persistence-planning/storage-design.md`.
- Current storage uses SQLite via `src-tauri/src/storage/migrations.rs` and `task_store.rs`.
- Current UI already has ReviewSession view models and an Activities rail.

## Requirements

- Add SQLite persistence for the MVP session model:
  - `agent_sessions`
  - `git_snapshots`
  - `review_sessions`
  - `review_file_decisions`
- Add backend commands for manual dashboard capture:
  - start a manual review session for a repository path and title;
  - refresh/capture the current Git snapshot for a review session;
  - list persisted review session summaries;
  - get one persisted review session detail.
- On manual session start:
  - read current Git status;
  - store an `AgentSession` with source/manual metadata;
  - store a `before` Git snapshot from the current branch/head/changes;
  - store an initial `ReviewSession`.
- On refresh/capture:
  - read current Git status;
  - store a `current` Git snapshot;
  - update ReviewSession current snapshot, risk/commit plan JSON, and review file decisions.
- Frontend should call typed wrappers under `src/lib/tauri/`; components must not call raw `invoke`.
- Activities should prefer persisted session summaries when available and fall back to current live/demo data.
- No real Git write operations.

## Acceptance Criteria

- [x] Migration version 2 creates session persistence tables and is idempotent.
- [x] Rust tests cover migration idempotency and session create/list/detail round-trip.
- [x] `New Activity` creates a persisted manual ReviewSession for the selected repository.
- [x] Refreshing the session captures a new Git snapshot and updates session detail.
- [x] Activities rail can show persisted sessions after app reload.
- [x] Browser/static preview remains safe and falls back without crashing.
- [x] `npm run build`, `npm run lint`, `npm run test:review-session`, and `cargo test --manifest-path src-tauri\Cargo.toml` pass.

## Verification Notes

- `cargo test --manifest-path src-tauri\Cargo.toml` passed with 19 tests.
- `npm run build` passed.
- `npm run lint` passed.
- `npm run test:review-session` passed.

## Definition of Done

- Backend storage and IPC contracts are implemented together.
- Frontend TypeScript contracts mirror Rust payloads.
- UI changes are scoped to Activity/session entry points.
- Destructive Git actions remain out of scope.
- Task is archived and session journal recorded after verification.

## Technical Approach

Use SQLite tables from the previous storage design, but implement a narrow MVP service:

1. `start_manual_review_session(repository_path, title)` captures base Git state and creates persisted session rows.
2. `refresh_review_session(review_session_id)` captures current Git state and updates the review session.
3. `list_review_sessions(repository_path?)` powers the left Activities rail.
4. `get_review_session(review_session_id)` returns detail data for future UI restore.

Risk assessment and commit plan JSON can initially reuse deterministic frontend model shapes or minimal backend metadata; the key value in this task is durable session-to-Git binding.

## Decision (ADR-lite)

**Context**: ADW cannot directly know external agent sessions unless it controls agent hooks or parses external logs. The user wants a dashboard, so the first reliable session source should be user-driven.

**Decision**: Implement manual Activity capture as the MVP session source. The dashboard owns ReviewSession persistence; Git snapshots are captured from the repository at user-triggered start/refresh moments.

**Consequences**:

- Works with any external agent because it depends only on Git and user action.
- Keeps future adapters possible (`trellis`, `codex`, `claude-code`, `cursor`) by storing `agent_source`.
- Does not require agent hook integration in this task.

## Out of Scope

- Agent hook capture.
- Parsing Claude Code/Codex/Cursor logs.
- Real commit execution.
- Recent-project management.
- Multi-session merge/conflict resolution.

## Technical Notes

- Relevant prior design: `.trellis/tasks/archive/2026-06/06-10-session-persistence-planning/storage-design.md`
- Backend storage pattern: `src-tauri/src/storage/task_store.rs`
- Backend command pattern: `src-tauri/src/commands/tasks.rs`
- Current ReviewSession UI model: `src/features/workspace/reviewSessionModel.ts`
- Shared contract spec: `.trellis/spec/shared/contracts.md`
