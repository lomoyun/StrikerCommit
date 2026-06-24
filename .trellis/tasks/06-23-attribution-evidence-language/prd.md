# Evidence Level Language

## Background

StrikerCommit should show evidence and never invent conclusions. Current internal language such as weak/captured/manual binding is useful for implementation but should be translated into user-facing trust labels.

## Product Goal

Unify evidence language across Git Binding, Commit Proposals, Turn/File attribution, and future Git Tree attribution.

User-facing labels:

```text
Scanned  : discovered during scan or import
Captured : captured in a snapshot
Assigned : manually assigned by a user
Inferred : inferred by the system from overlapping evidence
Known    : recorded fact produced or confirmed by the product
```

## Mandatory Pre-Execution Validation Gate

Before implementation, validate:

1. Product implementation target: restate which UI surfaces will use evidence labels.
2. Current implementation audit: inspect Git Binding UI, status badges, Commit Panel, source Turn labels, and copy dictionaries.
3. Gap assessment: list all current terms that conflict with the target language.
4. Task evaluation: decide whether to introduce a shared EvidenceBadge component or extend existing StatusBadge usage.
5. Execution decision: record exact terminology mapping before editing code.

## Scope

- Define a shared evidence model and copy table.
- Replace Git Binding UI text with Scanned / Captured / Assigned.
- Add evidence badges to Commit Proposals.
- Turn uncertain states into action prompts where possible.

## Evidence Semantics

```text
Scanned
  proves: repository was observed in this state during scan/import
  does not prove: full session ran in this branch

Captured
  proves: snapshot captured branch/head/files at a point in time
  does not prove: no branch switch happened before or after capture

Assigned
  proves: a user manually associated objects
  does not prove: Git historical fact

Inferred
  proves: system found overlapping evidence
  does not prove: confirmed causality

Known
  proves: recorded product fact or explicit user-confirmed fact
  does not prove: facts outside recorded scope
```

## Subtasks

- Task 4.1 Define EvidenceLevel vocabulary.
- Task 4.2 Replace current Git Binding labels.
- Task 4.3 Add evidence badge to Commit Proposals.
- Task 4.4 Add action-oriented copy for uncertain states.

## Acceptance Criteria

- UI no longer exposes weak/manual binding as primary user-facing labels.
- Assigned is never rendered as Git history.
- Inferred is visually and semantically weaker than Known.
- Uncertain states include a next action when possible.
- The same evidence vocabulary is reusable across workspace features.

## Out of Scope

- Backend persistence of assigned relationships.
- Historical commit attribution inference.
- Full copy rewrite outside attribution surfaces.

## Validation

- `npm run test:review-session`
- `npm run build`
- `npm run lint`
- Manual copy review in light and dark themes.
