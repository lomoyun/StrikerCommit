# Task 6 Pre-Execution Validation

## Gate Status

Executed on 2026-06-23 before writing the persistence boundary design.

## Product Implementation Target

Validate which attribution data must be durable and which should remain local UI state.

Target classification:

```text
UI preference       : panel sizes, expanded groups, selected view
Workspace relation  : assigned branch, user-adjusted commit proposal
Historical evidence : captured snapshot, turn event, diff, real commit hash
```

## Current Code and Feature Audit

Inspect before implementation:

- `src/features/workspace/V2Workbench.tsx`
- `src/features/workspace/reviewContextModel.ts`
- `src/features/workspace/gitBindingModel.ts`
- `src/features/workspace/GitBindingPanel.tsx`
- `src/features/workspace/useReviewSessions.ts`
- storage keys used by workspace hooks
- backend or Tauri commands that load sessions, snapshots, diffs, and Git state
- `.trellis/spec/frontend/state-management.md`
- `.trellis/spec/shared/contracts.md` before backend contract work

Audit questions:

- Which localStorage values are only UI preferences?
- Which values affect product truth or attribution relationships?
- What historical evidence already comes from captured data?
- What relation is manually assigned and currently lost across devices?
- Does this slice require backend schema/API work, or should it remain design-only?

Audit result:

- UI preferences are stored in localStorage across `App`, `ResizableColumns`, `V2Workbench`, `WorkspaceOverview`, `GitContextPanels`, `V2InsightRail`, `useRepositoryWorkspace`, and `useReviewSessions`.
- Manual Session -> Branch assignment is currently stored as `adw.session.manualBranchBinding:<sessionId>`.
- Commit Proposal edits and include/exclude changes are currently local React state in `WorkspaceChanges`.
- Historical evidence already exists in `ReviewSessionDetails`, `ReviewSessionShell`, `GitSnapshotRecord`, `SessionTurn.changedFiles`, `TurnDiffSnapshot`, and `ReviewSessionFileDiff`.
- Shared contracts define session/snapshot/turn/diff data, but no durable assignment or proposal draft contract yet.

## Gap Assessment Template

| Data category / relation | Current status | Gap | Evidence |
| --- | --- | --- | --- |
| UI preference boundary | partial | Many localStorage keys are legitimate UI state, but not documented as non-truth. | `adw.reviewContext`, pane sizes, collapsed groups, theme/language. |
| Session -> Branch Assigned | partial | Exists as local MVP only. | `manualBranchBindingKey(sessionId)`. |
| Commit Proposal draft | partial | UI supports edits, but state is local only. | `WorkspaceChanges` local state. |
| Captured snapshot evidence | implemented | Backend contract already owns snapshots and turn/file evidence. | `GitSnapshotRecord`, `ReviewSessionDetails`, `SessionTurn`. |
| Known vs Inferred commit attribution | missing | No contract yet. | Shared contracts do not model commit attribution. |

Use `implemented`, `partial`, or `missing` for current status.

## Task Evaluation

Decide before implementation:

- If backend contract changes are required, split design and implementation into separate tasks.
- Do not move UI preferences to backend.
- Do not overwrite captured evidence with manually assigned relationships.
- Do not render inferred commit attribution as Known.

Evaluation result:

- This slice should remain design-only.
- Backend schema/API changes need a follow-up task with Rust and shared contract tests.
- Current UI should continue using localStorage for preferences but must not depend on it as attribution truth.

## Execution Decision

Record persistence boundaries before editing code:

- local-only keys: theme, language, repository path, ReviewContext, selected ids, panel sizes, collapsed groups, insight sections, preload disabled.
- workspace relation candidates: SessionBranchAssignment and CommitProposalDraft.
- historical evidence sources: GitSnapshotRecord, ReviewSessionDetails/Shell, SessionTurn, TurnDiffSnapshot, ReviewSessionFileDiff, future real commit hash.
- backend contract candidates: SessionBranchAssignment, CommitProposalDraft, CommitAttribution.
- design-only versus implementation: design-only in this task; no migration or backend command changes.
- out-of-scope items: automatic Git actions, snapshot mutation, inferred-as-known attribution, schema migration.

## Completion Audit - 2026-06-23

### Implemented

- Added `persistence-design.md` with classification of UI preference, workspace relation, and historical evidence.
- Designed durable `SessionBranchAssignment`.
- Designed durable `CommitProposalDraft`.
- Designed future `CommitAttribution` with Known/Inferred/Assigned semantics.
- Recorded implementation phasing and non-goals.

### Validation

- Reviewed against frontend state-management rule: frontend localStorage may persist UI preferences, but not product truth.
- Reviewed against shared contracts: current contracts already own snapshots, turns, file diffs, and review session shell/deep tiers; assignment/proposal draft contracts are missing and should be separate follow-up work.

### Remaining Limits

- No backend schema/API is implemented in this task.
- Proposal drafts and branch assignment remain local until follow-up persistence tasks are created.

## Verification Plan

- Design review against `.trellis/spec/frontend/state-management.md`.
- Design review against `.trellis/spec/shared/contracts.md` before any backend schema work.
- If code is changed: `npm run test:review-session`, `npm run build`, and `npm run lint`.
