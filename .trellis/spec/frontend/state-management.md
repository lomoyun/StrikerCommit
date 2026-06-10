# Frontend State Management

State should mirror the ADW workflow: selected workspace, current task, selected change, active panel, and async results.

## State Categories

- Local UI state: open dialogs, selected tab, pane sizing, expanded groups.
- Workspace state: selected repository, branch, current task, selected file.
- Server/backend state: repository status, diff, tasks, summaries, cleanup suggestions, commit suggestions.
- Derived state: counts, grouped changes, risk badges, disabled action reasons.

## Ownership Rules

- Keep local UI state near the component that owns it.
- Promote state only when multiple panels must coordinate. Example: selected changed file is shared by Change Explorer and Diff Viewer.
- Backend state should be fetched through hooks and typed Tauri wrappers.
- Derived state should be computed with pure functions and memoized only when needed.

## Suggested Store Boundary

If a global store is introduced, limit it to workspace coordination:

- repository path,
- selected task id,
- selected file path,
- active bottom panel,
- refresh tokens or timestamps.

Do not store full diffs, raw AI responses, or large cleanup results in a global store by default.

## Persistence

- User data and task history persist in SQLite through Rust.
- Frontend may persist UI preferences such as pane size or theme, but must not become the source of truth for tasks.

## Anti-Patterns

- Duplicating the same backend result in multiple stores.
- Mutating backend response objects in place.
- Deriving business rules in React that should be returned by Rust services.
- Keeping stale selected file/task after repository changes.
