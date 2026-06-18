# Session Progressive Loading Architecture

## Background

The Session workspace currently risks becoming slow when a Session contains many turns, files, prompts, AI insights, or diffs. The UI should become interactive from lightweight data first, then progressively load deeper data by view, selection, and expansion.

## Goal

Introduce a progressive loading architecture for Sessions:

```text
Fast Load -> Shell Load -> Deep Load -> On-demand Load
```

Overview and Session lists must load quickly from summaries. The Session page should render a lightweight shell first. Heavy Turn details, file diffs, prompt text, and AI Insight content should load asynchronously only when needed.

## Scope

- Define data tiers and ownership across frontend and Tauri backend.
- Split Session loading into summary, shell, turn detail, file diff, and insight requests.
- Preserve stale UI data during refresh.
- Keep each panel independently usable when another panel is loading or fails.
- Keep Snapshot, Git status, Codex import, Manual Session, and commit logic compatible.

## Child Tasks

1. `06-18-session-loading-data-contracts`
2. `06-18-session-shell-backend-commands`
3. `06-18-session-frontend-load-state`
4. `06-18-session-shell-rendering`
5. `06-18-turn-detail-on-demand-loading`
6. `06-18-file-diff-on-demand-loading`
7. `06-18-ai-insight-scope-loading`
8. `06-18-session-preload-request-priority`
9. `06-18-progressive-loading-persistence-stale-guards`
10. `06-18-session-progressive-loading-performance`

## Acceptance Criteria

- Opening the app and Overview only requires fast Session summaries.
- Entering Session view loads a lightweight Session shell, not full deep data.
- Clicking a Turn loads only that Turn's deep details.
- Clicking a file loads only that file's diff.
- AI Insight loads by current scope and does not block the main workspace.
- Slow or failed deep requests do not block the Session list, header, timeline, or file list.
- State restoration after refresh follows the same progressive order.

## Validation

- `npm run lint`
- `npm run build`
- `npm run test:review-session`
- Backend tests for new Tauri commands and storage/service selectors.
- Manual smoke test with a large Session containing many turns and files.
