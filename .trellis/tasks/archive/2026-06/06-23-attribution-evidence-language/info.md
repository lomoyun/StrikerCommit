# Task 4 Pre-Execution Validation

## Gate Status

Executed on 2026-06-23 before changing evidence language and badges.

## Product Implementation Target

Validate the surfaces that need evidence language.

Target vocabulary:

```text
Scanned
Captured
Assigned
Inferred
Known
```

The UI must explain what each label proves and what it does not prove.

## Current Code and Feature Audit

Inspect before implementation:

- `src/features/workspace/GitBindingPanel.tsx`
- `src/features/workspace/gitBindingModel.ts`
- `src/features/workspace/WorkspaceChanges.tsx`
- `src/features/workspace/V2ReviewWorkspace.tsx`
- `src/features/workspace/V2Workbench.tsx`
- any shared badge/status components in the workspace feature
- current copy strings for weak, captured, manual, binding, inferred, commit, and source labels

Audit questions:

- Which internal terms are visible to users today?
- Which labels imply fact when the product only has inference?
- Is there already a shared badge component suitable for EvidenceBadge?
- Which uncertain states can provide an action instead of only a warning?

Audit result:

- Git Binding UI exposed implementation language: `Git Binding`, `Weak binding`, and `Manual binding`.
- Git Binding model had useful internal strength values: `weak`, `captured`, `manual`.
- Commit Proposal model already used evidence levels but UI rendered raw lowercase values.
- Session file proposal chips rendered raw lowercase evidence level.
- Existing `StatusBadge` is enough for the first shared EvidenceBadge behavior; a separate component is not necessary yet.

## Gap Assessment Template

| Surface / term | Current status | Gap | Evidence |
| --- | --- | --- | --- |
| Git Binding labels | partial | UI exposed weak/manual binding terms. | `GitBindingPanel` rendered `Git Binding`; `gitBindingModel` returned `Weak binding` and `Manual binding`. |
| Commit Proposal evidence | partial | Evidence existed but appeared as raw lowercase values. | `WorkspaceChanges` rendered `proposal.evidenceLevel`. |
| Turn/File attribution evidence | partial | Proposal chip evidence existed but was raw lowercase. | `V2ReviewWorkspace` rendered `proposal.evidenceLevel`. |
| Assigned vs historical fact wording | partial | Manual binding description said it did not prove execution, but label still sounded internal. | `Manual branch binding`. |
| Uncertain state next actions | partial | Descriptions existed but not in a shared copy table. | Per-surface ad hoc copy. |

Use `implemented`, `partial`, or `missing` for current status.

## Task Evaluation

Decide before implementation:

- If Commit Proposal is not implemented yet, create the reusable evidence model first and wire proposal badges in Task 3.
- Prefer a shared `EvidenceBadge` only if it reduces duplicate status logic.
- Preserve internal implementation terms if useful, but translate them at UI boundaries.

Evaluation result:

- Keep internal `GitBindingStrength` values because they describe implementation source.
- Add a shared evidence copy table for user-facing labels and semantics.
- Use existing `StatusBadge` with shared copy in this slice; defer a separate `EvidenceBadge` until more surfaces reuse it.

## Execution Decision

Record the mapping before editing code:

- internal term -> user label: `weak -> Scanned`, `captured -> Captured`, `manual -> Assigned`.
- description copy: shared `evidenceModel.ts` records proves, does-not-prove, next action, and label for Scanned/Captured/Assigned/Inferred/Known.
- visual tone: Captured/Known success, Assigned primary, Inferred warning, Scanned muted.
- action prompts: Scanned recommends capture/assignment; Assigned recommends review/reset.
- out-of-scope copy: full app-wide copy rewrite and historical commit attribution inference.

## Completion Audit - 2026-06-23

### Implemented

- Added shared `evidenceModel.ts` with `Scanned`, `Captured`, `Assigned`, `Inferred`, and `Known` copy.
- Git Binding UI now displays `Git Evidence` with Scanned/Captured/Assigned labels.
- Assigned branch wording explicitly states it is not Git history and does not prove original execution branch.
- Commit Proposal and excluded-file evidence badges now render user-facing labels instead of lowercase internal values.
- Session proposal chips also render user-facing evidence labels.

### Validation

- `npm run test:review-session` passed.
- `npm run build` passed.
- `npm run lint` passed.

### Remaining Limits

- A dedicated `EvidenceBadge` component is not introduced yet; existing `StatusBadge` is still sufficient.
- Historical `Known` vs `Inferred` commit attribution is reserved for later Git history attribution work.

## Verification Plan

- `npm run test:review-session`
- `npm run build`
- `npm run lint`
- Manual copy review in light and dark themes.
- Confirm Assigned is not presented as Git history.
