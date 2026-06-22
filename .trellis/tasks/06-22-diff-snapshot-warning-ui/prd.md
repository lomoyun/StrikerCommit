# Clarify Diff Snapshot Skipped UI

## Goal

Ensure `skippedTooManyFiles` is understood as "Turn snapshot was not persisted" rather than "file diff cannot be viewed".

## Required Changes

- Keep the backend snapshot guard unless a separate backend performance decision changes it.
- Show skipped snapshot messaging only when no live/on-demand diff is available.
- Use actionable wording: "Turn snapshot was skipped. Click to load this file diff."
- De-emphasize snapshot source metadata in the Diff header.
- Keep unavailable/error diff states visually distinct from skipped snapshot states.

## Acceptance Criteria

- Large Turn users can still click files and see diffs.
- Once a live file diff is loaded, skipped snapshot warning is hidden.
- Snapshot skipped, unavailable diff, and load error are visually distinct.

## Validation

- Pure tests for visible warning behavior.
- Manual check with a Turn containing more than 20 changed files.
