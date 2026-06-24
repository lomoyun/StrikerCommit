# Task 1 Pre-Execution Validation

## Gate Status

Completed for the current Task 1 slice on 2026-06-23 before implementation began.

If Task 1 expands beyond the recorded execution decision below, rerun this gate and append a new audit section before editing more code.

## Product Implementation Target

Enable Overview / Session / Changes to behave as three views over one selected review object. The first implementation slice should preserve and restore:

- active workspace view;
- selected review session id when available;
- selected Turn id;
- selected file path;
- future selected Commit Proposal id.

The target workflow is:

```text
Select Turn in Session -> switch to Changes -> Changes keeps the same Turn context.
Select file in Changes -> switch to Session -> Session keeps the same file context.
Refresh page -> restore view, Turn, and file when still valid.
```

## Current Implementation Audit

- `V2Workbench` owns `activeView` and `selectedTurnId`.
- `activeView` is restored from `?view=` or `adw.workspaceView`.
- `selectedTurnId` is restored only from `adw.selectedTurnId`, not from URL.
- `ReviewWorkspace` owns Session selected file locally via `adw.session.selectedFilePath`.
- `useRepositoryWorkspace` owns working-tree selected file via `adw.selectedFilePath`.
- `WorkspaceChanges` receives `selectedTurnId` but does not own or receive selected file path.
- `WorkspaceOverview` receives `selectedTurnId` and uses `data.selectedDiff?.path` for file selection, which comes from repository diff state.
- There is no single `ReviewContext` model and no query state for `sessionId`, `turnId`, `filePath`, or `commitProposalId`.

## Gap Assessment

- View persistence: partial. `view` is in URL/localStorage, but not part of a typed review context.
- Session persistence: partial. selected session is owned by review session hook, but not encoded into the workbench context.
- Turn persistence: partial. localStorage only, no query state, no typed validation helper.
- File persistence: partial. split between repository workspace and Session local state, no shared workbench context.
- Commit Proposal persistence: missing. Not yet implemented by earlier roadmap tasks.
- Cross-view highlight: missing. No protocol yet.

## Task Evaluation

The task is still the correct first step. Existing state can be reused, but it needs a small `ReviewContext` model to centralize encoding, decoding, validation, and persistence. This should remain frontend-only and must not duplicate backend data.

## Execution Decision

Implement a minimal ReviewContext foundation:

1. Add a pure `reviewContextModel.ts` with context type and query/localStorage helpers.
2. Update `V2Workbench` to derive `activeView`, `selectedTurnId`, and selected file path from ReviewContext.
3. Pass selected file path into Session and Changes panes.
4. Persist `view`, `sessionId`, `turnId`, and `filePath` to URL query and localStorage.
5. Add model tests for context decode, sanitize, and query encode behavior.

Commit Proposal id support will be included in the type and query helpers, but full proposal linking remains out of scope for Task 1.

## Completion Audit - 2026-06-23

### Implemented

- Added `ReviewContext` as the shared view/session/turn/file/proposal selection model.
- Encoded and decoded review context through URL query state.
- Persisted review context through `adw.reviewContext` while keeping legacy `adw.workspaceView`, `adw.selectedTurnId`, and selected file preferences.
- Passed selected file path into Overview, Session, and Changes.
- Scoped Changes files to selected Turn when a Turn is active.
- Restored selected Session from `ReviewContext.sessionId` when the session exists in the activity list.
- Highlighted selected file in the Session file list and Diff file strip.
- Kept full Commit Proposal linking out of scope until Task 3.

### Acceptance Evidence

- Selecting a Turn in Session survives switching to Changes: `V2Workbench` derives `selectedTurnId` from `ReviewContext`; `WorkspaceChanges` filters files by selected Turn.
- Selecting a file in Changes survives switching to Session: `V2Workbench.selectFile` writes `filePath`; `ReviewWorkspace` derives `activeFilePath` from the shared selected file and highlights it.
- Refresh restores view and best-effort selected object: `initialReviewContext()` merges legacy preferences, stored review context, and query state; `ReviewContext.sessionId` can restore the selected session when present.
- Invalid query state degrades safely: `sanitizeReviewContext()` keeps only allowed session, turn, and file ids once live data is available.
- Backend data is not duplicated: the context stores only ids, view, and file path, not full diffs, sessions, or AI payloads.

### Validation

- `npm run test:review-session` passed.
- `npm run build` passed.
- `npm run lint` passed.
- `git diff --check` passed with line-ending warnings only.

### Remaining For Later Tasks

- Cross-view target flash/highlight beyond normal selected state remains minimal.
- `commitProposalId` is only modeled and persisted; proposal generation and proposal navigation belong to Task 3 and Task 2.
