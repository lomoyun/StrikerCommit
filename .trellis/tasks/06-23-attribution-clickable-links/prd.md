# Clickable Attribution Links

## Background

The most important broken edges in the product information architecture are:

```text
Session File -> Changes Commit Proposal
Changes File -> Session Turn
Commit Proposal -> Agent Turn / File
```

Current UI may display source Turn or file information, but those references need to become clickable attribution objects.

## Product Goal

Users should be able to move along the attribution chain without manually re-locating context after switching workspaces.

Target workflow:

```text
Changes file item
  -> click source Turn chip
  -> Session opens the exact Turn and highlights the file

Session scoped file
  -> click Proposed Commit chip
  -> Changes opens the matching Commit Proposal
```

## Mandatory Pre-Execution Validation Gate

Before implementation, validate:

1. Product implementation target: restate which attribution edge will become clickable in this task slice.
2. Current implementation audit: inspect Changes file cards, Session scoped file list, source Turn calculation, navigation state, and any existing chips or links.
3. Gap assessment: mark E4, E5, and E6 as `implemented`, `partial`, or `missing`.
4. Task evaluation: confirm dependency on `ReviewContext`; if missing, either implement a minimal bridge or pause until context task lands.
5. Execution decision: record exact clickable surfaces and fallback behavior before editing code.

## Scope

- Turn source chips in Changes file rows.
- Proposed Commit chips in Session file rows once Commit Proposals exist.
- Source Turn and file backlinks inside Commit Proposal cards.
- Overview relationship node links only after ReviewContext is available.

## Subtasks

- Task 2.1 Changes file item -> source Turn link.
- Task 2.2 Session file item -> Commit Proposal link.
- Task 2.3 Commit Proposal -> source Turn / file backlink.
- Task 2.4 Overview relationship node -> deep-link context.

## Acceptance Criteria

- A user can click from a Changes file to the Session Turn that changed it.
- A user can click from a Session file to its suggested Commit Proposal.
- A user can click from a Commit Proposal back to the contributing Turn and files.
- Multi-Turn file sources are represented compactly and do not overflow cards.
- Links preserve context and visibly highlight the target object.

## Out of Scope

- Generating Commit Proposals from scratch if the proposal model is not available.
- Inferring historical Git commits as facts.
- Drag-and-drop proposal reorganization.

## Validation

- `npm run test:review-session`
- `npm run build`
- `npm run lint`
- Manual smoke: Changes -> Session -> Changes attribution loop.
