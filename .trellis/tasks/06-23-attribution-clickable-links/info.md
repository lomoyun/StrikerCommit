# Task 2 Pre-Execution Validation

## Gate Status

Executed on 2026-06-23 for the first implementation slice.

## Product Implementation Target

Validate the exact attribution edge this slice will make clickable.

Target workflows:

```text
Changes file -> source Turn chip -> Session opens the Turn and highlights the file
Session file -> proposed Commit chip -> Changes opens the Commit Proposal
Commit Proposal -> source Turn / file -> Session or Diff opens the source object
```

## Current Code and Feature Audit

Inspect before implementation:

- `src/features/workspace/V2Workbench.tsx`
- `src/features/workspace/reviewContextModel.ts`
- `src/features/workspace/WorkspaceChanges.tsx`
- `src/features/workspace/V2ReviewWorkspace.tsx`
- `src/features/workspace/V2ScopedDiffPane.tsx`
- `src/features/workspace/V2TurnTimeline.tsx`
- existing source Turn derivation helpers and file grouping helpers
- current tests in `tests/reviewSessionModel.test.mjs`

Audit questions:

- Does `ReviewContext` support the target jump?
- Does Changes already know source Turn ids for each file?
- Does Session scoped file UI have a place for proposal links?
- Does a Commit Proposal model exist yet, or should proposal links wait for Task 3?
- Can multi-Turn sources be displayed without making file rows too tall?

Audit result:

- `ReviewContext` is available and supports `view`, `sessionId`, `turnId`, and `filePath`.
- `V2Workbench` already provides `selectTurnInSession()` and `selectFile()` for writing the shared context.
- `WorkspaceChanges` already receives `selectedTurnId` and `selectedFilePath`, and can filter files by selected Turn.
- `WorkspaceChanges.FileTreeItem` already derives source Turns through `sourceTurnsForFile()`, but renders them as plain text.
- `V2ReviewWorkspace` can highlight the selected Turn and selected file after Task 1.
- `CommitPanel` is still a single commit message panel; no structured Commit Proposal model exists yet.
- Session scoped file rows do not have a valid proposal id to link to yet.

## Gap Assessment Template

| Edge / requirement | Current status | Gap | Evidence |
| --- | --- | --- | --- |
| E5 Changes file -> Session Turn | partial | Source Turn text exists but is not clickable. | `WorkspaceChanges.FileTreeItem` renders `Turn ${turns.map(...).join(", ")}` as plain text. |
| E4 Session file -> Commit Proposal | missing | No proposal id or proposal stack exists yet. | `CommitPanel` only renders `commitPlan.message`, included count, and excluded count. |
| E6 Commit Proposal -> Turn / file | missing | No Commit Proposal card exists to host backlinks. | Task 3 owns `CommitProposal` model and proposal stack. |
| Multi-source Turn display | partial | Multiple Turns are joined into one text string; compact but not actionable. | `sourceTurnsForFile()` can return many Turns. |
| Target highlight after jump | partial | Session can highlight selected Turn/file through ReviewContext; no transient flash yet. | Task 1 selected state is present in `V2Workbench` and `V2ReviewWorkspace`. |

Use `implemented`, `partial`, or `missing` for current status.

## Task Evaluation

Decide before implementation:

- If Task 1 ReviewContext is incomplete, pause or implement only a minimal bridge.
- If Task 3 Commit Proposal is unavailable, implement only Changes -> Session Turn and record proposal links as blocked by Task 3.
- If existing file cards are too dense, use compact chips and details-on-demand instead of expanding cards.

Evaluation result:

- Task 1 dependency is ready enough for E5.
- Task 3 dependency is not ready, so E4 and E6 must not be implemented with fake proposal data.
- The correct first slice is `Changes file -> source Turn chip -> Session`.
- The UI should keep file rows compact: show up to two Turn chips and a small overflow count.

## Execution Decision

Record the selected slice here before editing code:

- clickable surfaces: source Turn chips inside `WorkspaceChanges` file rows.
- context fields to update: `view=session`, `turnId=<source turn id>`, `filePath=<file path>`, and current `sessionId`.
- fallback for missing proposal: do not render proposal links until Task 3 creates structured proposals.
- high-risk UI areas: avoid nesting interactive buttons inside a file-row button; keep multi-source display compact.
- out-of-scope items: Session file -> Commit Proposal links, Commit Proposal backlinks, and Overview relationship deep links.

## Verification Plan

- `npm run test:review-session`
- `npm run build`
- `npm run lint`
- Manual smoke: Changes file source Turn chip opens Session with the correct Turn and file selected.
- Manual smoke: multi-Turn file source remains compact.

## Slice Completion Audit - 2026-06-23

### Implemented

- Changes file rows now render source Turns as compact clickable chips.
- Clicking a source Turn chip updates the shared review context to `view=session`, the target `turnId`, and the file path.
- Clicking a source Turn chip requests the selected Turn detail through the existing on-demand loader.
- Multi-source files show at most two Turn chips plus a compact overflow count.
- The row no longer nests source Turn buttons inside a file-row button.

### Validation

- `npm run lint` passed.
- `npm run build` passed.
- `npm run test:review-session` passed.

### Remaining Dependency

- E4 and E6 remain intentionally incomplete until Task 3 provides structured `CommitProposal` ids and cards.
- After Task 3 lands, return to this task to wire Session file -> Commit Proposal and Commit Proposal -> Turn/file backlinks.

## Completion Audit - 2026-06-23

### Implemented After Task 3

- Session file rows now show the generated Commit Proposal chip when a file belongs to a proposal.
- Clicking a Session file proposal chip switches to Changes and selects `commitProposalId` plus the file path.
- Changes proposal cards highlight the selected proposal from ReviewContext.
- Proposal file rows can select the related file in the Diff Viewer.
- Proposal source Turn chips can jump back to Session using the first proposal file as the anchor file.
- `ReviewContext` now validates `commitProposalId` against generated proposal ids.

### Validation

- `npm run build` passed.
- `npm run lint` passed.
- `npm run test:review-session` passed.
- `git diff --check` passed with line-ending warnings only.

### Remaining Limits

- Proposal ids are generated frontend ids; proposal persistence belongs to Task 6.
- Proposal chip copy/evidence language is basic and will be refined in Task 4.
