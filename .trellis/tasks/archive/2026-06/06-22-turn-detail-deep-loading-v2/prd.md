# Refine Turn Detail Deep Loading

## Goal

Keep Turn timeline rendering lightweight while loading deep Turn detail only when the user selects a Turn or when delayed preload chooses the next likely Turn.

## Required Changes

- Confirm Turn shells include only metadata needed for timeline scanning.
- Ensure selected Turn detail loads transcript, events, prompt trace, commands, and analysis snapshot.
- Keep Turn detail loading isolated from file list and Diff Viewer.
- Show partial UI when shell exists but deep detail is still loading.

## Acceptance Criteria

- Timeline remains interactive before Turn detail finishes.
- Prompt trace and reasoning-related content appear after selected Turn detail loads.
- Turn detail failure does not break file diff loading.

## Validation

- Tests for shell-to-detail merge behavior.
- Smoke test selecting multiple Turns quickly.
