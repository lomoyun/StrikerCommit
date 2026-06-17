# Vibe Coding Workspace UI Redesign

## Product Structure

The AI Development Workspace now uses three primary views:

- Overview: project cockpit for Git status, session flow, file impact, and the Git Repository -> Session -> Turn -> File relationship.
- Session: detailed agent review workspace with compact session list, vertical turn timeline, scoped files, diff viewer, and AI Insight.
- Changes: focused Git change review with grouped files, full diff viewer, risk/test context, and commit suggestion panel.

The top bar preserves the current project context while switching views through `?view=overview`, `?view=session`, and `?view=changes`.

## Interaction Notes

- Selecting a Session updates the active review session.
- Selecting a Turn scopes files, diff context, and AI Insight to that Turn.
- Selecting a file loads its real working-tree diff through the existing Tauri diff command.
- Theme, language, selected view, and selected Turn are persisted in local storage.
- Destructive Git actions are not executed from this UI; commit/stage/delete related controls remain preview or analysis actions unless a backend command exists.

## Local Preview

Build and serve the static preview:

```bash
npm run build
npm run dev
```

Open:

- `http://127.0.0.1:1420/?view=overview`
- `http://127.0.0.1:1420/?view=session`
- `http://127.0.0.1:1420/?view=changes`

Preview screenshots from the latest verification run are stored under `.tmp/`:

- `.tmp/workspace-overview.png`
- `.tmp/workspace-session.png`
- `.tmp/workspace-changes.png`
