# Manual Activity Usage Flow

## Product Description

Manual Activity turns ADW into a dashboard for external agent work. The app does not need to run Codex, Claude Code, Cursor, or another agent directly. Instead, the user marks a review session in ADW, lets an external agent modify the selected Git repository, then captures the current Git snapshot back into the dashboard.

The feature maps:

```text
Activity -> AgentSession -> GitSnapshot -> ReviewSession
```

This makes the left Activities rail a durable list of review sessions rather than a temporary view of the current working tree.

## User Flow

1. Start the desktop app.
2. Click `Open Project` and choose a Git repository.
3. Click `Start` in the Activities panel.
4. Let an external agent edit the repository.
5. Return to ADW and click `Capture`.
6. Click an Activity card to restore its persisted session metadata.
7. Review the mapped branch, base commit, current head, captured time, and review file count.

## What Start Does

`Start` creates a manual ReviewSession:

- reads current Git branch/head/status;
- persists an `agent_sessions` row with `agent_source = manual`;
- stores a `before` Git snapshot;
- creates a `review_sessions` row;
- adds file decision metadata for current changed files.

## What Capture Does

`Capture` updates the selected ReviewSession:

- reads current Git branch/head/status again;
- stores a new `current` Git snapshot;
- updates the ReviewSession current snapshot pointer;
- refreshes review file decision metadata.

## Current Limits

- ADW does not yet capture external agent hooks automatically.
- Activity titles are generated automatically.
- Real Git commit execution is still preview-only.
- Stale session warnings are not yet shown as a dedicated state.
