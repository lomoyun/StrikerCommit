# Define Session Load State Model V2

## Goal

Create a consistent state model for Session progressive loading so UI panels can distinguish foreground loading, background preload, skipped snapshots, cached data, and recoverable errors.

## Required Changes

- Audit current `AsyncStatus`, `fileDiffStatusByKey`, `turnStatusById`, and insight status maps.
- Define how the UI distinguishes:
  - `idle`
  - foreground `loading`
  - background preload
  - `success`
  - `error`
  - snapshot skipped
  - retryable unavailable data
- Keep backend data as source of truth; derive UI-only state in frontend.
- Avoid storing full diff payloads in global state beyond the current keyed cache.

## Acceptance Criteria

- Foreground user actions have distinct status from background preloads.
- Snapshot skipped state does not masquerade as file diff failure.
- Existing call sites can render loading/empty/error states without guessing from warning text.

## Validation

- Pure tests for state derivation helpers.
- `npm run test:review-session`
