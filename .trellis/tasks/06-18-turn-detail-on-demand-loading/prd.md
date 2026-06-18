# Implement Turn Detail On Demand Loading

## Background

Turn timeline navigation should be immediate. Heavy Turn detail such as full prompt, agent result, command logs, and analysis should load only when a Turn is selected or expanded.

## Goal

Load Turn deep details on demand and merge them back into the selected Session state without blocking the timeline.

## Required Changes

- Trigger Turn detail loading when a non-`all` Turn is selected.
- Show a per-Turn loading badge or local content skeleton.
- Cache loaded Turn details by Session id and Turn id.
- Surface Turn-specific errors near the Turn and dependent panels.
- Preserve the lightweight Turn summary while detail is loading.

## Acceptance Criteria

- Selecting a Turn immediately updates selection state.
- Slow Turn detail loading does not block file list or Diff panel selection.
- Re-selecting a loaded Turn uses cached detail.
- Error state is scoped to the affected Turn.

## Validation

- `npm run lint`
- `npm run build`
- Focused manual test by rapidly switching Turns.
