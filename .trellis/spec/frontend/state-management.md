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

## Review Context

`ReviewContext` is the shared navigation coordinate for the Overview, Session, and Changes views. It may include `view`, `sessionId`, `turnId`, `filePath`, and `commitProposalId`.

- Persist only small selection coordinates in URL query state and localStorage.
- Never persist full diffs, raw prompt traces, AI summaries, or Git analysis payloads in frontend storage.
- Sanitize restored ids against the currently loaded sessions, turns, files, and commit proposals before applying them.
- A restored context may select a Session/Turn/File, but backend session data remains the source of truth.

Good:
```ts
mergeReviewContext(current, { view: "session", sessionId, turnId, filePath }, options)
```

Bad:
```ts
localStorage.setItem("reviewContext", JSON.stringify({ diff, promptTrace, aiInsight }))
```

## Session Progressive Loading

Session review uses a two-layer loading model:

- Fast layer: Session shell, Turn shells, file metadata, counts, statuses, and risk summaries render first.
- Deep layer: Turn details, prompt trace, commands, AI insight, and file diffs load only from explicit selection, scoped retry, or delayed background preload.

Foreground user actions must win over background work. File diff loading should happen when a user selects or retries a file, and selected Turn detail should load when a user selects or retries a Turn. Do not add effects that automatically foreground-load the default file or restored Turn on Session entry.

Background preload must be bounded, delayed, and disposable. Use a context key or generation token to clear or ignore queued preload work when the Session, Turn, or selected file changes. Preload only eligible files: skip selected, binary, large, untracked, generated, debug/temp/log, and build-output files. Keep diff caches scoped and bounded, and clear them when switching repositories.

## Anti-Patterns

- Duplicating the same backend result in multiple stores.
- Mutating backend response objects in place.
- Deriving business rules in React that should be returned by Rust services.
- Keeping stale selected file/task after repository changes.
