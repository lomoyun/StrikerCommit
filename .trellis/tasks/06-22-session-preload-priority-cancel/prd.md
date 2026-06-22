# Add Preload Priority And Cancellation Guards

## Goal

Make background preload useful but never disruptive: foreground clicks win, preload starts after a delay, and stale preload work is abandoned when Session or Turn context changes.

## Required Changes

- Increase preload delay from immediate/very short delay to a deliberate idle window.
- Keep foreground selected file and selected Turn higher priority than background jobs.
- Add generation tokens or equivalent stale guards for preload queue context.
- Clear or ignore queued jobs when selected Session or Turn changes.
- Keep max concurrent background jobs bounded.

## Acceptance Criteria

- Rapid Turn switching does not continue visible loading/errors for old Turn context.
- Foreground file selection is not delayed by queued preload jobs.
- Background preload is bounded and does not flood IPC calls.

## Validation

- Pure tests for queue ordering, dedupe, and generation invalidation.
- Smoke test rapid Turn/file switching.
