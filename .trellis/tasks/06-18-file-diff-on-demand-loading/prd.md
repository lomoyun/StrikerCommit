# Implement File Diff On Demand Loading

## Background

Full diffs are often the heaviest part of Session review. The Session shell should not carry all file diffs. Diff Viewer should load the selected file diff on demand.

## Goal

Load file diffs only when a file is selected in Session or Changes context.

## Required Changes

- Add scoped diff keys such as `sessionId:filePath` and `sessionId:turnId:filePath`.
- Load selected file diff asynchronously.
- Cache file diffs by scoped key.
- Render Diff Viewer skeleton, empty, binary/unsupported, and error states.
- Keep unified and side-by-side display modes compatible with async diff data.

## Acceptance Criteria

- Session shell does not require all full diffs.
- Clicking a file shows an immediate selected state and local Diff loading state.
- Failed diff loading does not block Turn timeline or AI Insight.
- Cached file diff is reused when returning to the same file/scope.

## Validation

- `npm run lint`
- `npm run build`
- Manual test with modified, added, deleted, untracked, empty diff, and unsupported diff files.
