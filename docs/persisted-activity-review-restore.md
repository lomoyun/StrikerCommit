# Persisted Activity Review Restore

## Product Description

Persisted Activity Review Restore makes Activity rows usable as review sessions. A user can manually bind one agent work session to one captured Git snapshot, then return later and click that Activity to review the exact file set captured for that session.

This supports the dashboard model:

```text
Activity -> Review Files -> Cleanup Suggestions -> Risk -> Commit Plan
```

## What It Does

- Uses the selected Activity's persisted `currentSnapshot.changedFiles` as the Review Workspace file source.
- Restores persisted file decisions such as `keep`, `ignore`, `delete_candidate`, and `exclude_from_commit` when paths still match.
- Updates visible counts, additions/deletions, risk, impacted areas, and commit-plan included/excluded files from the selected Activity.
- Keeps live repository status as the default when no Activity is selected.

## Current Limitation

Raw diff hunks are not persisted yet. When reviewing a historical Activity, the file list and risk/commit context are restored, but the diff pane does not reuse the current working-tree diff because that could misrepresent the historical snapshot.

## Manual Usage

1. Open a Git project from the top project picker.
2. Click `Start Activity` before or during an external agent run.
3. After the agent changes files, click `Capture Snapshot`.
4. Click any Activity in the left timeline.
5. Review Files, Cleanup, Risk, and Commit Plan now reflect that Activity's captured Git snapshot.

## Expected User Outcome

The user no longer has to mentally map timeline sessions to live Git state. The dashboard can show which files belonged to a specific manual agent session and make that session reviewable even after later changes are captured into other Activities.
