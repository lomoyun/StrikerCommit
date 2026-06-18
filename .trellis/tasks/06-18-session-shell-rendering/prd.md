# Implement Session Shell Rendering

## Background

The Session page should render a useful structure as soon as shell data is available, even before deep Turn details, full diffs, and full AI Insight are loaded.

## Goal

Wire Session view components to render from `ReviewSessionShell` first.

## Required Changes

- Render Session Header from shell data.
- Render vertical Turn timeline from lightweight Turn summaries.
- Render file list and file tabs from shell file summaries.
- Add localized skeletons for shell loading.
- Add local shell error and retry UI in the central Session workspace.
- Keep Session list and top navigation usable while shell loads.

## Acceptance Criteria

- Switching to Session view does not blank the full workbench.
- Shell loading/error states are local to the Session workspace.
- Header, timeline, and file list appear before deep data when available.
- Diff and AI Insight panels can show their own pending states without blocking shell UI.

## Validation

- `npm run lint`
- `npm run build`
- Manual Session view smoke test with no selected Session, loading Session, and shell error fallback.
