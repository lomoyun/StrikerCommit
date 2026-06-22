# Complete Session Loading Empty Error UI

## Goal

Make each Session panel self-explanatory under loading, empty, degraded, skipped, and error states.

## Required Changes

- Add "Click to load Diff" empty state where appropriate.
- Add foreground Diff skeleton for selected file loading.
- Add subtle background preload indicator if useful.
- Add Turn detail skeleton and local failure state.
- Add retry actions for file diff and Turn detail failures.
- Keep panels scrollable and stable while content loads.

## Acceptance Criteria

- Users can tell whether data is absent, loading, skipped, failed, or available on demand.
- A failed deep request does not make the whole Session page unavailable.
- Retry actions are scoped to the failed panel.

## Validation

- Manual checks for no Session, no files, Turn with no files, failed diff, and failed Turn detail.
- `npm run lint`
- `npm run build`
