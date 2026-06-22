# Session Progressive Loading V2

## Background

Session loading already uses a progressive architecture, but the current behavior is still more aggressive than desired:

- The first active file can auto-load without an explicit user click.
- Background preload starts quickly and can keep loading stale Turn resources after the user switches context.
- Preload selection is based on the first few files rather than file value, size, or risk.
- `skippedTooManyFiles` can read like a failed diff even though on-demand diff loading is still available.
- Loading, background loading, empty, skipped, and retry states are not clearly separated in the UI.

## Goal

Upgrade Session loading to a strict two-layer strategy:

```text
Fast layer:
  Session shell, Turn shells, file metadata, counts, status, risk summary.

Deep layer:
  Turn details, prompt trace, commands, AI insight, and file diffs loaded by selection or delayed preload.
```

The page should become interactive from lightweight data first. User-selected files and Turns should always load at foreground priority. Background preload should be delayed, bounded, eligible-file only, and safe to abandon when the user changes context.

## Non-Goals

- Do not remove existing Session Capture Snapshot, Codex/manual import, Git status, commit, cleanup, or AI insight flows.
- Do not replace real data with static fixtures.
- Do not raise backend diff snapshot limits as the primary fix.
- Do not load all Turn diffs when entering Session view.

## Child Tasks

1. `06-22-session-load-state-model-v2`
2. `06-22-file-diff-click-first-loading`
3. `06-22-turn-detail-deep-loading-v2`
4. `06-22-session-preload-priority-cancel`
5. `06-22-preload-eligibility-cache-control`
6. `06-22-diff-snapshot-warning-ui`
7. `06-22-session-loading-empty-error-ui`
8. `06-22-session-progressive-loading-v2-tests`

## Acceptance Criteria

- Opening Session view does not block on full Turn details or all file diffs.
- The timeline and file list render from shell/metadata first.
- Clicking a file loads only that file's diff at foreground priority.
- Clicking a Turn loads only that Turn's deep data.
- Background preload starts only after a short delay and never blocks foreground actions.
- Switching Turn or Session abandons stale preload queue work from the previous context.
- Binary, large, temporary, generated, or low-value files are not background preloaded.
- `skippedTooManyFiles` is presented as a skipped snapshot, not a failed diff.
- Every main panel has clear loading, empty, degraded, error, and retry states.

## Validation

- `npm run lint`
- `npm run build`
- `npm run test:review-session`
- `npm run test:session-perf`
- Session smoke test with a large Session and rapid Turn/file switching.
