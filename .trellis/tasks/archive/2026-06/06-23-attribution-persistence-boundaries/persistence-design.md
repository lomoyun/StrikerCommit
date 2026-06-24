# Attribution Persistence Boundary Design

## Goal

Keep UI preferences local, persist user-owned attribution relations durably, and never mix inferred relationships with historical facts.

## Current State Classification

### UI Preference

These can remain in localStorage because they describe the current browser workspace, not product truth:

- `adw.theme`
- `adw.language`
- `adw.repositoryPath`
- `adw.workspaceView`
- `adw.reviewContext`
- `adw.selectedTurnId`
- `adw.selectedFilePath`
- `adw.session.selectedFilePath`
- `adw.selectedReviewSessionId`
- `adw.session.mainColumns`
- `adw.session.reviewColumns`
- `adw.changes.columns`
- `adw.changes.gitTree.branchHeight`
- `adw.overview.changedOnly`
- `adw.overview.sessionDetailOpen`
- `adw.overview.collapsedFileDirs`
- `adw.insight.expandedSections`
- `adw.session.preloadDisabled`

Rule: these values may restore navigation and layout, but must not be treated as historical attribution.

### Workspace Relation

These are user decisions about the relationship between objects. They should become durable product data:

- Session -> assigned branch
- Commit Proposal draft message edits
- Commit Proposal include/exclude file adjustments
- Future manually confirmed Commit -> Session/Turn attribution

Current gap:

- `adw.session.manualBranchBinding:<sessionId>` is a local MVP. It changes product interpretation but is lost across devices and can be confused with captured evidence if the UI is not explicit.
- Commit Proposal include/exclude/message edits are local React state only.

### Historical Evidence

These are already backend-owned or should remain backend-owned:

- `GitSnapshotRecord`
- `ReviewSessionDetails.beforeSnapshot`
- `ReviewSessionDetails.currentSnapshot`
- `ReviewSessionShell.turns`
- `SessionTurn.changedFiles`
- `TurnDiffSnapshot`
- `ReviewSessionFileDiff`
- real Git commit hash once recorded by a product-controlled commit action

Rule: historical evidence is append-only or versioned. Assigned relations must reference it, not overwrite it.

## Proposed Durable Models

### SessionBranchAssignment

Purpose: persist an Assigned relationship without overwriting Captured snapshot evidence.

```ts
interface SessionBranchAssignment {
  id: string;
  sessionId: string;
  repositoryPath: string;
  branch: string;
  headCommit?: string;
  evidenceLevel: "assigned";
  assignedAt: string;
  assignedBy: "user";
  note?: string;
}
```

Frontend behavior:

- Show Captured/Scanned evidence from snapshots by default.
- If an assignment exists, show Assigned as a user relation.
- Provide reset/remove assignment.
- Never mutate `currentSnapshot.branch` or `currentSnapshot.headCommit`.

Backend follow-up:

- Add Tauri commands to get/set/remove session branch assignment.
- Store by `session_id`.
- Return assignment alongside `ReviewSessionShell` or as a separate lightweight relation command.

### CommitProposalDraft

Purpose: persist user changes to proposal grouping without treating the proposal as a real commit.

```ts
interface CommitProposalDraft {
  id: string;
  sessionId: string;
  repositoryPath: string;
  baseHeadCommit: string;
  proposals: CommitProposalDraftItem[];
  excludedFiles: CommitProposalExcludedFile[];
  evidenceLevel: "assigned";
  updatedAt: string;
}

interface CommitProposalDraftItem {
  id: string;
  message: string;
  files: string[];
  sourceTurnIds: string[];
  reason: string;
  confidence: "low" | "medium" | "high";
  generatedFrom?: string;
}

interface CommitProposalExcludedFile {
  path: string;
  reason: string;
  sourceTurnIds: string[];
}
```

Frontend behavior:

- Generated proposals remain derived and can be rebuilt.
- Once the user edits message/include/exclude, persist a draft as Assigned.
- If `baseHeadCommit` changes, show the draft as stale until refreshed.
- Copying commands still does not execute Git.

Backend follow-up:

- Add commands to save/load/delete proposal drafts.
- Do not write to Git index or create commits from this model.

### CommitAttribution

Purpose: model historical commit attribution without exaggerating inference.

```ts
interface CommitAttribution {
  id: string;
  repositoryPath: string;
  commitHash: string;
  sessionIds: string[];
  turnIds: string[];
  filePaths: string[];
  evidenceLevel: "known" | "inferred" | "assigned";
  source: "productCommit" | "userAssigned" | "fileOverlapInference";
  confidence: "low" | "medium" | "high";
  createdAt: string;
}
```

Semantics:

- `known`: created by a product-controlled commit action or explicit confirmed record.
- `assigned`: user manually linked a commit to Session/Turn/File.
- `inferred`: system found overlap by files, time, branch, or head ancestry.

UI rule:

- Known can be rendered as recorded fact.
- Assigned must say it is a user relation.
- Inferred must say it is not confirmed causality.

## Implementation Phasing

1. Keep current UI preferences local.
2. Add backend persistence for `SessionBranchAssignment`.
3. Add backend persistence for `CommitProposalDraft`.
4. Add `CommitAttribution` only after commit execution or commit history attribution workflows are designed.

## Non-Goals

- No automatic `git add`.
- No automatic `git commit`.
- No mutation of captured snapshots.
- No migration in this design slice.
- No rendering inferred attribution as Known.

