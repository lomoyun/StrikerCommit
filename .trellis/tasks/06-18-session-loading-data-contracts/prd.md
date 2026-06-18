# Define Session Loading Data Contracts

## Background

Session data currently mixes lightweight list fields with heavy detail fields. This makes it hard to know which UI panels require which data and encourages full Session loading too early.

## Goal

Define explicit contracts for progressive Session loading:

- `ReviewSessionSummary`
- `ReviewSessionShell`
- `ReviewSessionTurnDetail`
- `ReviewSessionFileDiff`
- `ReviewSessionInsight`

## Required Changes

- Audit existing `ReviewSessionSummary`, `ReviewSessionDetails`, `SessionTurn`, and file diff payloads.
- Classify every field as `fast`, `shell`, or `deep`.
- Decide which fields remain compatible with existing payloads and which new types are needed.
- Update TypeScript contracts and Rust IPC structs only where required.
- Document fallback behavior for older full-detail loading during migration.

## Acceptance Criteria

- Each workbench panel has a clear data dependency tier.
- Summary data is enough for Overview and Session list.
- Shell data is enough for Session header, Turn timeline, and file list.
- Deep data is excluded from shell contracts unless required for first paint.
- Contracts preserve existing Session data and do not require data migration.

## Validation

- TypeScript compile passes.
- Rust compile passes if IPC structs change.
- Contract changes are reflected in frontend wrapper types.
