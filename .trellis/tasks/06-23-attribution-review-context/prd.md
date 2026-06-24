# Global Review Context and Deep Links

## Background

Overview, Session, and Changes currently behave mostly as separate workspaces. The product goal is for them to act as three perspectives over the same selected review object.

The core missing foundation is a global review context that can represent the selected Session, Turn, File, and Commit Proposal across workspace changes.

## Product Goal

When a user selects a Turn or file in one workspace, switching views should preserve that object and show it from the new perspective.

Target workflow:

```text
Select Turn in Session
  -> switch to Changes
  -> Changes highlights or filters files affected by that Turn

Select file in Changes
  -> switch to Session
  -> Session highlights source Turn and scoped file
```

## Mandatory Pre-Execution Validation Gate

Before implementation, validate:

1. Product implementation target: describe the exact context-preservation workflow this task will enable.
2. Current implementation audit: inspect current `view`, `selectedTurnId`, selected file persistence, URL query state, localStorage usage, and workspace navigation code.
3. Gap assessment: mark current context behavior as `implemented`, `partial`, or `missing` for Session, Turn, File, and Commit Proposal.
4. Task evaluation: identify whether existing state can be reused or whether a new context model is needed.
5. Execution decision: record the proposed implementation scope before editing code.

## Scope

- Define a `ReviewContext` model.
- Encode and decode ReviewContext to URL query or equivalent persisted state.
- Preserve selected Session / Turn / File across Overview, Session, and Changes.
- Add a lightweight highlight protocol for deep-linked objects.

## Suggested Model

```ts
interface ReviewContext {
  view: "overview" | "session" | "changes";
  sessionId?: string;
  turnId?: string;
  filePath?: string;
  commitProposalId?: string;
}
```

## Subtasks

- Task 1.1 Define `ReviewContext` and helper functions.
- Task 1.2 Establish URL query / local restore behavior.
- Task 1.3 Consolidate current selected Turn / selected file state into ReviewContext.
- Task 1.4 Add cross-view highlight state for deep links.

## Acceptance Criteria

- Selecting a Turn in Session survives switching to Changes.
- Selecting a file in Changes survives switching to Session.
- Refresh restores the current view and best-effort selected object.
- Invalid query state degrades to a valid session, turn, or file without blank panels.
- No backend data is duplicated into frontend global state.

## Out of Scope

- Persisting user-edited attribution relations to the backend.
- Implementing Commit Proposal generation.
- Redesigning Overview relationship visualization.

## Validation

- `npm run test:review-session`
- `npm run build`
- `npm run lint`
- Manual smoke through `?view=overview`, `?view=session`, and `?view=changes`.
