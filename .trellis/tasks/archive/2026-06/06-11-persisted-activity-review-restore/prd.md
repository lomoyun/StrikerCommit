# Persisted Activity Review Restore

## Goal

When a user selects a persisted Activity, the Review Workspace should render that Activity's captured Git snapshot instead of only changing timeline metadata.

## User Need

The product is a dashboard for mapping agent sessions to Git state. A manual Activity already persists session metadata and Git snapshots, but users still need the central review surface to switch to the selected session's files so they can inspect what that agent session changed.

## Scope

- Restore file groups, review counts, additions/deletions, risk, and commit-plan context from the selected persisted Activity.
- Preserve review file decisions from persisted `reviewFiles` when paths match the captured snapshot.
- Keep live repository status as the default when no Activity is selected.
- Add a short product description and manual usage guide.

## Out of Scope

- Persist raw diff hunks.
- Add new database tables or IPC fields.
- Automatically ingest external agent runtime logs.
- Execute real commits.

## Acceptance Criteria

- Clicking an Activity in the timeline updates the central Review Workspace to that Activity's captured files.
- Empty or clean snapshots render stable empty states instead of falling back to unrelated live dirty files.
- Persisted review decisions are reflected in the file review model when available.
- The task includes user-facing usage notes in `docs/`.
- `npm run build`, frontend review-session test, and relevant backend tests are run or explicitly reported if unavailable.

## Product Notes

This turns Activities from passive history rows into selectable review sessions. The user can manually start an Activity before or during an agent run, capture a snapshot after changes appear, and later click that Activity to review the exact file set associated with that session.
