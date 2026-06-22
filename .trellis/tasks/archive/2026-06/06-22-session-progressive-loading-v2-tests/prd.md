# Add Session Progressive Loading V2 Tests

## Goal

Create regression coverage for the V2 progressive loading behavior so future UI work does not reintroduce eager diff loading or stale preload issues.

## Required Tests

- Stable scoped cache keys.
- Clicked file receives foreground priority.
- Background preload queue dedupes jobs.
- Preload generation invalidates stale queued work.
- Large/binary/untracked/temporary files are excluded from background preload.
- Cache pruning keeps recent selected diffs.
- `skippedTooManyFiles` warning hides after live on-demand diff is loaded.
- Large Session render and rapid Turn/file switching remain responsive.

## Acceptance Criteria

- Pure tests cover state and selector logic.
- Perf test covers large Session model operations.
- Smoke test exercises Session entry, Turn selection, file selection, and Diff rendering.

## Validation

- `npm run test:review-session`
- `npm run test:session-perf`
- `npm run smoke:session`
