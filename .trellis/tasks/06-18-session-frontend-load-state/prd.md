# Refactor Session Frontend Load State

## Background

The Session hook should not expose a single global loading/error state for all Session operations. Summary, shell, Turn detail, file diff, and insight requests have different UI owners and failure scopes.

## Goal

Refactor frontend Session state into independent progressive loading states and caches.

## Required Changes

- Keep `listStatus/listError` for Session summaries.
- Add shell cache and status by Session id.
- Add Turn detail cache and status by Turn id.
- Add file diff cache and status by scoped file key.
- Add insight cache and status by scope key.
- Preserve stale data while refreshes are in flight.
- Ignore outdated responses after selected Session, Turn, or file changes.

## Acceptance Criteria

- Opening the app only triggers summary refresh.
- Session view triggers shell loading for the selected Session.
- Turn, diff, and insight requests are independent.
- A failed Turn detail request only marks that Turn or dependent insight, not the whole Session page.
- Components receive typed state instead of inferring loading from null data.

## Validation

- `npm run lint`
- `npm run build`
- `npm run test:review-session`
