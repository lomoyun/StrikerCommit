# Make File Diff Loading Click First

## Goal

Make the user-selected file the only foreground file diff request. Session entry should render file metadata first and avoid loading many file diffs before the user acts.

## Required Changes

- Review the current `activeFilePath` effect in `V2ReviewWorkspace`.
- Decide whether the default first file should auto-load or show a "Click to load Diff" state.
- Ensure clicking a file calls `loadFileDiff(sessionId, filePath, turnId)` at foreground priority.
- Reuse cached diff data when returning to a file/scope key.
- Add retry behavior for failed foreground diff requests.

## Acceptance Criteria

- Session entry does not start broad file diff loading.
- Clicking one file loads one scoped diff.
- A cached file diff is reused without duplicate requests.
- Failed file diff load is local to Diff Viewer and can be retried.

## Validation

- Pure tests for scoped diff key and cache behavior.
- Manual smoke with modified, added, deleted, untracked, and large-file cases.
