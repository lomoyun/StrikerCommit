# Review Session View Model

## Goal

Create the first real product abstraction for session + Git management: a ReviewSession view model that aggregates agent metadata, Git status, review files, cleanup suggestions, risk assessment, and commit plan.

## Requirements

- Add typed frontend/shared contracts for:
  - `AgentSession`
  - `GitSnapshot`
  - `ReviewSession`
  - `ReviewFile`
  - `ReviewDecision`
  - `RiskAssessment`
  - `RiskReason`
  - `CommitPlan`
  - `CommitCheck`
- Implement a pure builder function:

```ts
buildReviewSession(input): ReviewSession
```

- Builder input should reuse existing data:
  - current task
  - repository status
  - selected diff
  - summary result
  - cleanup suggestions
  - commit suggestion
- Classify review files into:
  - `task`
  - `related`
  - `debug`
  - `temp`
- Derive initial review decisions:
  - source/test/config files default to `pending`
  - debug/temp/untracked files default to `exclude_from_commit` or `delete_candidate`
- Derive risk assessment with rule-based logic:
  - large diff
  - deleted files
  - config/schema changes
  - missing tests
  - cleanup pending
- Derive commit plan:
  - recommended files
  - excluded files
  - commit message/type/scope
  - checklist

## Acceptance Criteria

- [ ] A ReviewSession can be generated without backend schema changes.
- [ ] File grouping and decision defaults are deterministic.
- [ ] Risk level and commit checklist are deterministic.
- [ ] Existing V2 Demo Mode can use ReviewSession sample data.
- [ ] Unit tests cover grouping, decision defaults, risk rules, and commit plan derivation.
- [ ] `npm run lint` and `npm run build` pass.

## Out of Scope

- SQLite persistence.
- Real Git writes.
- Agent hook capture.
- UI redesign beyond minimal compatibility with existing V2 components.
