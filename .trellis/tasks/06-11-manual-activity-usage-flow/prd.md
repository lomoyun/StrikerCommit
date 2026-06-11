# Manual Activity Usage Flow

## Goal

Make the manual session-to-Git mapping usable from the dashboard UI. A user should be able to open a project, start an Activity, let an external agent change the repository, capture the current Git snapshot, and click a persisted Activity to restore its session context.

## Requirements

- Rename the visible Activity creation action from generic `+ New` to a clearer `Start Activity`.
- Add a `Capture Snapshot` action for the selected/current persisted Activity.
- Clicking an Activity should load its persisted review session detail.
- Show selected Activity snapshot context in the dashboard so the user can understand the mapping:
  - base commit;
  - current head;
  - branch;
  - last captured time;
  - number of review files.
- Keep browser/static preview safe; actions may no-op or show preview notices when Tauri runtime is unavailable.
- Add a task-level product description and user guide after implementation.
- For future tasks, include product description and usage notes in the task PRD/delivery notes before finishing.

## Acceptance Criteria

- [x] Activities panel exposes `Start Activity` and `Capture Snapshot`.
- [x] `Start Activity` creates a persisted manual ReviewSession.
- [x] `Capture Snapshot` refreshes the selected persisted ReviewSession with current Git state.
- [x] Clicking an Activity loads its persisted session detail and marks it selected.
- [x] UI displays base/head mapping metadata for selected persisted session.
- [x] Product description and usage guide exist for this delivered task.
- [x] `npm run build`, `npm run lint`, `npm run test:review-session`, and `cargo test --manifest-path src-tauri\Cargo.toml` pass.

## Delivery Notes

- Product/user guide: `docs/manual-activity-usage-flow.md`
- Added frontend delivery convention to `.trellis/spec/frontend/quality-guidelines.md`.
- `Start` maps the selected repository's current Git status to a persisted manual ReviewSession.
- `Capture` refreshes the selected persisted ReviewSession's current Git snapshot.

## Verification Notes

- `npm run build` passed.
- `npm run lint` passed.

## Technical Approach

- Extend `useReviewSessions` with `load(reviewSessionId)` and selected-session id handling.
- Extend `V2Data` to carry selected persisted session metadata.
- Wire `ActivitiesPanel` buttons to `onNewActivity`, `onCaptureActivity`, and `onSelectActivity`.
- Keep backend unchanged unless frontend wiring reveals a missing contract.

## Product Description

This feature turns ADW Activities into a manual control surface for mapping external agent work to Git snapshots. The dashboard does not need to run the agent. The user marks the beginning of a review session and later captures the repository's current Git state after external work.

## User Guide

1. Open ADW desktop mode.
2. Click `Open Project` and select a Git repository.
3. Click `Start Activity` before or after starting external agent work.
4. Let Codex, Claude Code, Cursor, or another agent modify files in that repository.
5. Return to ADW and click `Capture Snapshot`.
6. Click an Activity in the left rail to restore its persisted session detail.
7. Review base/head, changed file count, diff, risk, cleanup, and commit suggestion panels.

## Out of Scope

- Automatic agent hook capture.
- Real Git commit execution.
- Editing Activity title/prompt after creation.
- Multi-session merge/conflict resolution.

## Technical Notes

- Existing backend commands: `start_manual_review_session`, `refresh_review_session`, `get_review_session`, `list_review_sessions`.
- Existing frontend hook: `src/features/workspace/useReviewSessions.ts`.
- Main UI surface: `src/features/workspace/V2Workbench.tsx`.
