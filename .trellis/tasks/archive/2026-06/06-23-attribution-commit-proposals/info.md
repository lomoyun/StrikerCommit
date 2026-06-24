# Task 3 Pre-Execution Validation

## Gate Status

Executed on 2026-06-23 before the Commit Proposal model and UI slice.

## Product Implementation Target

Validate the Commit Panel workflow before implementation.

Target workflow:

```text
Changed files + source Turns + risk + file roles
  -> deterministic Commit Proposal stack
  -> user reviews proposal files, reason, confidence, evidence
  -> user copies message or safe git command text
```

Important boundary: a Commit Proposal is not a real Git commit and must not be rendered as historical fact.

## Current Code and Feature Audit

Inspect before implementation:

- `src/features/workspace/WorkspaceChanges.tsx`
- `src/features/workspace/scopedDiffModel.ts`
- `src/features/workspace/turnFileGroupingModel.ts`
- `src/features/workspace/GitContextPanels.tsx`
- `src/features/workspace/GitBindingPanel.tsx`
- review session file and Turn models
- cleanup suggestions, risk summaries, and current commit message UI
- copy action patterns
- tests in `tests/reviewSessionModel.test.mjs`

Audit questions:

- What file role, suffix, status, risk, and Turn attribution data already exists?
- Is the current commit panel a single message, a summary, or a structured plan?
- Can proposals be built as a pure frontend derivation without backend changes?
- Which files should be excluded by default?
- Which proposal fields can be tested as pure functions?

Audit result:

- Existing `reviewSession.commitPlan` contains one message, recommended files, excluded files, split suggestions, and checklist.
- Existing review files already provide `role`, `group`, `decision`, status, additions, and deletions.
- Existing Turns provide `changedFiles`, allowing file -> source Turn attribution.
- Existing risk model is session-level, not per-proposal, but can drive conservative confidence.
- Existing Changes Commit Panel is a single-message panel with copy action, not a proposal stack.
- No backend contract change is required for the first slice because proposals can be deterministic frontend derivations.

## Gap Assessment Template

| Requirement | Current status | Gap | Evidence |
| --- | --- | --- | --- |
| CommitProposal model | missing | Need typed frontend model. | `CommitPlan` only has one message and file arrays. |
| Proposal generator | missing | Need deterministic grouping by Turn and file role. | No `CommitProposal` builder existed. |
| Excluded file model | partial | `commitPlan.excludedFiles` exists, but has no reason/evidence/source Turns. | Existing panel displays only counts. |
| Proposal stack UI | missing | Current UI is one textarea. | `WorkspaceChanges.CommitPanel` rendered `plan.message`. |
| Copy proposal text | partial | Existing copy only copies one message. | `copyText(plan.message, ...)`. |
| Copy git command sequence | missing | No command serialization existed. | No helper for `git add` / `git commit` sequence. |
| Minimal manual adjustment | partial | Review file decisions exist, but proposal-local include/exclude and message edit are absent. | `ReviewWorkspace` has decisions, `CommitPanel` has no proposal state. |

Use `implemented`, `partial`, or `missing` for current status.

## Task Evaluation

Decide before implementation:

- If proposal generation needs data not available on the frontend, implement the model and UI only for available data and document the backend gap.
- If risks cannot be attributed per file, use proposal-level confidence and explain the limitation.
- Keep first slice deterministic; do not call an LLM for final grouping.

Evaluation result:

- Keep this as frontend-derived proposal planning.
- Do not mutate backend `CommitPlan` or real Git state.
- Use source Turn attribution when present; otherwise mark proposals as scanned evidence.
- Keep manual adjustment local until Task 6 defines persistence boundaries.

## Execution Decision

Record the selected rules before editing code:

- grouping axis: primary source Turn, secondary file impact group from `turnFileGroupingModel`.
- exclusion rules: `delete_candidate`, `exclude_from_commit`, `ignore`, untracked, debug, and temp files are excluded by default.
- confidence rules: high for single-source non-other groups, medium for multi-source, low for missing source Turn or high-risk sessions.
- evidence level rules: `captured` when source Turns exist, `scanned` for scan-only proposals, `assigned` for manual include/exclude adjustments.
- copy command format: generate text-only `git add -- "<path>"` and `git commit -m "<message>"`; never execute.
- out-of-scope items: drag-and-drop regrouping, backend persistence, automatic stage/commit, LLM final grouping.

## Completion Audit - 2026-06-23

### Implemented

- Added `commitProposalModel.ts` with `CommitProposal`, `ExcludedFileProposal`, `CommitPlanDraft`, deterministic generation, manual adjustment application, and copy serialization helpers.
- Added unit coverage for proposal generation, include/exclude adjustment, and git command serialization.
- Replaced Changes Commit Panel single message UI with a Proposal Stack.
- Each proposal shows type, confidence, evidence level, editable message, reason, source Turns, files, and copy actions.
- Excluded files are separated with reasons and can be manually included into an Assigned proposal.
- Proposal files can be manually excluded into the excluded list.

### Validation

- `npm run lint` passed.
- `npm run build` passed.
- `npm run test:review-session` passed.

### Remaining For Later Tasks

- Proposal state is local UI state only; persistence belongs to Task 6.
- Evidence label copy is still basic; final trust-language polish belongs to Task 4.
- Task 2 still needs to wire proposal deep links now that proposal ids exist.

## Verification Plan

- `npm run test:review-session`
- `npm run build`
- `npm run lint`
- Unit tests for proposal generation rules.
- Manual smoke with mixed core, test, config, docs, debug, temp, and untracked files.
