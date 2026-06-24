# Add Session Preload And Request Priority

## Background

After progressive loading is in place, selected data should load first, and background preloading should improve perceived speed without overwhelming IPC or backend storage.

## Goal

Add a conservative preload queue and request priority model.

## Required Changes

- Prioritize user-initiated requests over background preloads.
- After shell load, preload the selected Turn detail and selected/default file diff.
- During idle time, preload the next Turn detail and the first few files in the active Turn.
- Limit concurrent deep requests to a small number, initially 2.
- Avoid duplicate requests for already-loading or cached resources.

## Acceptance Criteria

- User clicks are never queued behind background preload work.
- Background preloading improves repeat navigation but does not flood backend commands.
- Request deduplication prevents duplicate deep loads for the same key.
- Preloading can be disabled or bypassed if it causes regressions.

## Validation

- `npm run lint`
- `npm run build`
- Manual rapid-click test with many Turns/files.
