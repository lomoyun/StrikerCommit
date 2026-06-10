# Session Git Management

## Goal

Design and implement a product-level workflow that connects AI agent sessions with Git state. The product should manage what the agent did, what changed in Git, what needs review, what should be cleaned up, what is risky, and what commit plan is safe to apply.

## Product Model

```text
AgentSession
  records what the AI agent did

GitSnapshot
  records repository facts at a point in time

ReviewSession
  combines AgentSession + GitSnapshot into a reviewable workflow

ReviewSession
  -> Activity
  -> Review Files
  -> Cleanup Suggestions
  -> Risk Assessment
  -> Commit Plan
```

## Requirements

- Define `AgentSession`, `GitSnapshot`, `ReviewSession`, `ReviewFile`, `RiskAssessment`, and `CommitPlan` contracts.
- Bind each session to branch, base commit, current head, dirty state, changed files, and command history.
- Treat Git diff/status as raw material, not the UI product object.
- Make ReviewSession the main UI consumption model.
- Allow file-level review decisions: pending, keep, stage candidate, ignore, delete candidate, exclude from commit.
- Generate cleanup suggestions, risk assessment, and commit plan from the ReviewSession.
- Keep dangerous Git operations preview-only for the first implementation pass.
- Preserve future path for persistence and controlled execution.

## Implementation Phases

1. **Review Session View Model**: Type contracts and aggregation layer. No persistence and no real Git write operations.
2. **Review Session UI Binding**: Render V2 UI from ReviewSession instead of scattered hooks.
3. **Git Preview Decisions**: Add decision state and commit preview from included/excluded files.
4. **Session Persistence Planning**: Design storage/migration path for AgentSession and GitSnapshot; implementation optional after review.

## Acceptance Criteria

- [x] ReviewSession can be built from existing task, repository status, selected diff, summary, cleanup, and commit suggestion data.
- [x] UI can render Activities, Review Files, Insight, and Commit Rail from ReviewSession.
- [x] Review files support preview-level decisions without executing real Git writes.
- [x] Commit Plan distinguishes included and excluded files.
- [x] Risk and cleanup are visible as part of the session workflow.
- [x] Dangerous actions remain preview-only unless a later task explicitly enables controlled execution.

## Out of Scope

- Real `git add`, `git commit`, `git restore`, `git checkout`, or file deletion in the first pass.
- Multi-session merge/conflict resolution.
- Full terminal emulator.
- Full agent hook capture system.

## Subtasks

- `06-10-review-session-view-model`
- `06-10-review-session-ui-binding`
- `06-10-git-preview-decisions`
- `06-10-session-persistence-planning`
