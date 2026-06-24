# Attribution Workbench Roadmap

## Background

StrikerCommit is evolving from an AI Coding diff viewer into an attribution and commit decision workspace. The core product chain is:

```text
Git Repo -> Session -> Turn -> File -> Diff / Risk / Commit
```

The current three workspaces, Overview / Session / Changes, are directionally correct. The next product gap is that cross-workspace edges are not yet first-class clickable objects.

## Product Goal

Make StrikerCommit a workbench that shows evidence and attribution instead of inventing conclusions:

```text
See what the agent did. Decide what you commit.
```

The roadmap focuses on:

- preserving review context across workspaces;
- making Turn / File / Commit attribution clickable;
- upgrading Commit Panel into Commit Plan Proposal;
- unifying evidence language;
- making Overview a relationship navigator;
- defining persistence boundaries for attribution data.

## Mandatory Pre-Execution Validation Gate

Every child task under this roadmap must start with a validation pass before implementation. The implementer must record the result in the task notes or implementation log before editing code.

Required validation:

1. Product implementation target: restate the user-facing goal and the target workflow this task is supposed to enable.
2. Current implementation audit: inspect the relevant current code, UI behavior, state model, and tests.
3. Gap assessment: classify each requirement as `implemented`, `partial`, or `missing`, and state how far current behavior is from target behavior.
4. Task evaluation: confirm whether the task is still the right scope, whether dependencies are missing, and whether the PRD needs adjustment before execution.
5. Execution decision: only then proceed to implementation; if the gap is different from the PRD assumption, update the PRD or ask for confirmation first.

No task should start by directly writing code.

## Child Tasks

1. `06-23-attribution-review-context`
2. `06-23-attribution-clickable-links`
3. `06-23-attribution-commit-proposals`
4. `06-23-attribution-evidence-language`
5. `06-23-attribution-overview-navigator`
6. `06-23-attribution-persistence-boundaries`

## Recommended First Slice

The first execution slice should focus on the minimum attribution loop:

```text
Session File -> Commit Proposal -> Changes File -> Session Turn
```

Recommended child task subset:

- `06-23-attribution-review-context`
- `06-23-attribution-clickable-links`
- `06-23-attribution-commit-proposals`
- `06-23-attribution-evidence-language`

## Acceptance Criteria

- Each child task has a PRD with the mandatory pre-execution validation gate.
- The roadmap clearly separates proposal, inference, manual assignment, and historical fact.
- The roadmap does not require automatic Git commit, stage, discard, or branch switching.
- The roadmap preserves the three-workspace architecture.

## Validation

- Run `python ./.trellis/scripts/task.py validate 06-23-attribution-workbench-roadmap`.
- Confirm all child tasks are linked in `task.json`.
- Confirm each child task has a `prd.md`.
