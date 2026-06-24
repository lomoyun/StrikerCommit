# Commit Plan Proposal Stack

## Background

The current Commit Panel is closer to a commit message suggestion. The product direction is to make it a commit planning surface that explains how changed files should be split into one or more proposed commits.

The tool should present evidence and proposal reasoning, not automatically commit.

## Product Goal

Upgrade Commit Panel from a single message card to a proposal stack:

```text
Commit Plan
  -> Proposal 1: files, message, source turns, reason, confidence, evidence
  -> Proposal 2
  -> Excluded files: debug/temp/untracked/risky items
```

Each proposal should explain why files are grouped together and produce copyable Git command text.

## Mandatory Pre-Execution Validation Gate

Before implementation, validate:

1. Product implementation target: restate the intended Commit Plan workflow and clarify that proposals are not historical facts.
2. Current implementation audit: inspect current commit plan model, review file roles, turn/file mappings, cleanup suggestions, risk model, Changes commit panel, and copy actions.
3. Gap assessment: identify which proposal inputs already exist and which are missing.
4. Task evaluation: determine whether this task can remain frontend-derived or needs backend contract changes.
5. Execution decision: record the heuristic rules to implement before writing code.

## Scope

- Define `CommitProposal`, `ExcludedFileProposal`, and `CommitPlanDraft`.
- Implement a deterministic frontend proposal generator.
- Render Commit Panel as a proposal stack.
- Provide copy actions for proposal text and Git command sequences.
- Support minimum manual adjustment: edit message and include/exclude.

## Suggested Model

```ts
interface CommitProposal {
  id: string;
  type: "feat" | "fix" | "test" | "docs" | "chore" | "refactor";
  message: string;
  files: string[];
  sourceTurnIds: string[];
  reason: string;
  confidence: "low" | "medium" | "high";
  evidenceLevel: "scanned" | "captured" | "assigned" | "inferred" | "known";
}
```

## Heuristic Rules

- Main axis: Turn attribution.
- Secondary axis: impact group, such as Core, Tests, Config, Docs, Debug, Temp.
- Debug / Temp / risky untracked files default to excluded.
- Config and Docs generally become separate proposals unless strongly tied to one small functional change.
- High-risk files can be split into their own proposal.
- Every proposal must have a reason and confidence.

## Subtasks

- Task 3.1 Define CommitProposal frontend model.
- Task 3.2 Implement heuristic proposal generator.
- Task 3.3 Replace Commit Panel content with Proposal Stack.
- Task 3.4 Support copy proposal and Git command sequence.
- Task 3.5 Support minimum user adjustment.

## Acceptance Criteria

- Commit Panel can display multiple proposals.
- Every proposal has files, message, source turns, reason, confidence, and evidence level.
- Excluded files are clearly separated from commit proposals.
- Copying commands does not execute Git.
- The UI never presents a proposed commit as an already-created commit.

## Out of Scope

- Automatic `git add`, `git commit`, stage, unstage, discard.
- Drag-and-drop file movement between proposals in the first slice.
- LLM-only final commit split decisions.

## Validation

- `npm run test:review-session`
- `npm run build`
- `npm run lint`
- Unit tests for proposal generation rules.
- Manual smoke with mixed core/test/config/docs/debug/temp files.
