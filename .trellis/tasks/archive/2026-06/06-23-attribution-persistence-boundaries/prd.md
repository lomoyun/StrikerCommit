# Attribution Persistence Boundaries

## Background

Some attribution state is a local UI preference, while other attribution state is product data that should eventually persist beyond one browser session.

The current manual Session -> Branch assignment is a frontend-local MVP. This task designs the boundary before backend implementation.

## Product Goal

Classify attribution data into:

```text
UI preference       : panel sizes, expanded groups, selected view
Workspace relation  : assigned branch, user-adjusted commit proposal
Historical evidence : captured snapshot, turn event, diff, real commit hash
```

Then define how workspace relations and historical evidence should be persisted without confusing them.

## Mandatory Pre-Execution Validation Gate

Before implementation, validate:

1. Product implementation target: restate which data must become durable and why.
2. Current implementation audit: inspect localStorage keys, review session storage, Git snapshot storage, turn storage, and commit plan storage.
3. Gap assessment: classify existing data as UI preference, workspace relation, or historical evidence.
4. Task evaluation: decide whether this is design-only or requires backend schema/API changes in the current slice.
5. Execution decision: record the persistence boundary before editing code.

## Scope

- Design Session -> Branch Assigned persistence.
- Design Commit Proposal Draft persistence.
- Design Known vs Inferred historical commit attribution model.
- Document what should remain local-only.

## Subtasks

- Task 6.1 Attribution data classification.
- Task 6.2 Session -> Branch Assigned persistence design.
- Task 6.3 Commit Proposal user-adjustment persistence design.
- Task 6.4 Historical commit attribution design.

## Acceptance Criteria

- The team can tell which attribution state should not live only in localStorage.
- Assigned relationships do not overwrite Captured evidence.
- Proposal drafts can preserve user edits without pretending they are Git facts.
- Known and Inferred commit attribution are clearly separated.

## Out of Scope

- Implementing migrations in the first design pass.
- Changing Git history.
- Auto-committing from stored proposals.

## Validation

- Design review against `.trellis/spec/frontend/state-management.md`.
- Design review against `.trellis/spec/shared/contracts.md` before any backend schema work.
- Follow-up implementation tasks must include backend tests if schema/API changes are made.
