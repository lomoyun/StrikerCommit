# Add Session Shell Backend Commands

## Background

The frontend needs a fast Session structure without loading full prompts, complete turn outputs, complete AI analysis, or all diffs. The backend should expose typed Tauri commands that return only the required tier.

## Goal

Add backend support for Session shell and deep-loading endpoints.

## Required Changes

- Keep `listReviewSessions` as the fast summary endpoint.
- Add `getReviewSessionShell(sessionId)`.
- Add or refine `getReviewSessionTurn(sessionId, turnId)` as the Turn deep endpoint.
- Add `getReviewSessionFileDiff(sessionId, filePath, turnId?)`.
- Add `getReviewSessionInsight(scope)` if insight data is available separately.
- Ensure each command returns IPC-safe errors and does not panic on missing data.

## Acceptance Criteria

- `getReviewSessionShell` returns Session header data, lightweight Turn list, lightweight file list, and basic risk state.
- Shell command does not return complete diffs, long prompt text, or long AI output.
- Deep endpoints can fail independently without invalidating the Session shell.
- Existing Snapshot, Import Codex, Manual Session, and Git status logic remain compatible.

## Validation

- Rust tests or focused command/service tests for shell and missing-session cases.
- `npm run build` for frontend contract compatibility after wrappers are added.
- Existing Session model tests continue passing.
