# Striker Commit

Striker Commit is a local-first AI Development Workspace MVP built with Tauri, Rust, React, and TypeScript. It helps inspect repository changes, track local tasks, summarize work, review cleanup candidates, and preview commit messages.

The workbench now includes portable TLL Tasks: PRD / Plan editing, revision checks, checkpoints and handoffs, bounded Agent context, explicit review evidence links, and task-scoped commit preparation. See [TLL workbench guide](docs/tll-workbench.md). Task records remain in `.tll`; Git execution remains manual. Build with Node 22.20.0 to package the pinned TLL runtime.

The Task-centered workbench uses a shared light/dark visual system, Markdown documents, responsive panels and native conversation controls. See [visual upgrade and acceptance](docs/ui-visual-upgrade.md) for usage and before/after screenshots.

## MVP Capabilities

- Open a Git repository and inspect working tree status.
- View changed files and text diffs.
- Create, list, archive, and persist local tasks in SQLite.
- Save task snapshots with repository branch and change statistics.
- Generate change summaries with deterministic rules when no AI provider is configured.
- Analyze cleanup candidates by category and suggested action.
- Preview smart commit type, message, body, and split suggestions.

## Local Commands

DSH Agent now powers new built-in conversations, with native model/prompt settings,
streaming replies, session recovery and usage. See [DSH workbench usage](docs/dsh-agent-workbench.md).
Task context and commit preparation remain governed by [the TLL workflow](docs/tll-workbench.md).

```powershell
npm install
npm run build
npm run dev
```

`npm run dev` serves the built `dist/` folder at `http://127.0.0.1:1420/`. This is the recommended browser preview on Windows because Vite HMR can fail with `spawn EPERM` in this workspace.

For the desktop runtime:

```powershell
npm run tauri:dev
```

## Validation

Current MVP validation commands:

```powershell
cargo test --manifest-path src-tauri\Cargo.toml
npm run lint
npm run build
```

Latest baseline on this workspace:

- Rust tests: 17 passed.
- Frontend lint: passed.
- Frontend build: passed.
- `git status --porcelain=v1`: 282.89 ms.
- `git diff --numstat`: 196.29 ms.

## AI Provider Mocks

The MVP is deterministic without AI. Local mock provider switches are available for UI and fallback checks:

- `ADW_SUMMARY_PROVIDER=mock-success`
- `ADW_SUMMARY_PROVIDER=mock-fail`
- `ADW_SUMMARY_PROVIDER=mock-timeout`
- `ADW_COMMIT_PROVIDER=mock-success`
- `ADW_COMMIT_PROVIDER=mock-fail`

## Safety Limits

- The MVP does not execute real `git commit`.
- The MVP does not run `git add`, amend, push, or delete files.
- Cleanup `delete` actions are preview-only and require confirmation UI.
- Cleanup candidates are validated against the selected repository boundary in Rust.
- Browser preview cannot call Tauri IPC; use `npm run tauri:dev` for full task, summary, cleanup, and commit suggestion workflows.
