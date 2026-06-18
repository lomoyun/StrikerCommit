# Add Progressive Loading Persistence And Stale Request Guards

## Background

The workbench persists selected Session, Turn, file, active view, and panel sizes. Progressive loading must restore this state without causing full deep loads on startup or allowing old request responses to overwrite the current view.

## Goal

Make refresh and restore behavior safe for progressive loading.

## Required Changes

- Persist selected Session id, Turn id, file path, active view, panel sizes, and expanded AI Insight sections.
- Do not persist large diff, prompt, or insight payloads.
- Restore in progressive order: list first, shell only if needed by active view, deep data only for selected Turn/file/scope.
- Add request ids or equivalent stale guards for shell, Turn detail, file diff, and insight requests.
- Ignore stale responses that no longer match the selected Session/Turn/file/scope.

## Acceptance Criteria

- Refreshing Overview does not load Session shell or deep data.
- Refreshing Session restores selected Session and then loads only the needed shell/deep resources.
- Rapid Session/Turn/file switching cannot display mismatched data.
- Stale data can remain visible during refresh, but new responses cannot overwrite the wrong selection.

## Validation

- `npm run lint`
- `npm run build`
- Manual refresh and rapid-selection tests.
