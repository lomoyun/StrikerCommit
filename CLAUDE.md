# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Striker Commit / "AI Development Workspace" (ADW) — a **local-first** Tauri 2 desktop app. Rust core owns Git analysis, SQLite persistence, cleanup analysis, summary, and commit-suggestion; a React/TypeScript UI renders the workbench. The product is an IDE-plus-AI review workspace, **not** a marketing site (no landing page as primary experience).

Non-negotiable constraints (from `.trellis/spec/`):
- Core workflows work without a cloud service or AI provider. AI is enhancement, never the only path (`SummaryResult.mode = "ai" | "rules"`, commit suggestions degrade to warnings).
- No destructive Git/file action without explicit user confirmation + path-boundary validation. The MVP **never** executes real `git commit`, `git add`, amend, push, or deletes — all are preview-only.
- Cross-platform path handling in Rust; no Windows- or Unix-only assumptions.
- Repo scanning is designed for 10000+ file repositories and measured when changed.

## Commands

```powershell
npm install
npm run build              # tsc (typecheck) + vite build -> dist/
npm run typecheck          # tsc --noEmit
npm run lint               # eslint . --max-warnings=0
npm run dev                # serve built dist/ at http://127.0.0.1:1420  (recommended on Windows)
npm run vite:dev           # Vite HMR — may fail with spawn EPERM on this Windows workspace; prefer `dev`
npm run tauri:dev          # full desktop runtime with Tauri IPC (required for task/summary/cleanup/commit flows)
npm run tauri:build        # production desktop bundle

# Rust backend
cargo test --manifest-path src-tauri\Cargo.toml
cargo build  # run from src-tauri/

# Frontend node tests (plain .mjs, compiled via a separate tsconfig)
npm run test:review-session
npm run test:session-perf
npm run smoke:session      # CDP-driven Chrome smoke against served dist/ (needs CHROME_PATH)
```

Validation baseline the repo expects to pass: `cargo test` (src-tauri) + `npm run lint` + `npm run build`. There is no Jest/Vitest test runner — frontend tests are standalone Node `.mjs` scripts compiled through `tsconfig.review-session-test.json`.

**Browser preview caveat**: `npm run dev` serves a static bundle with no Tauri runtime, so `__TAURI_INTERNALS__` is absent. `src/lib/tauri/invoke.ts` throws `"Tauri runtime is unavailable in browser preview"` for any IPC call, and `App.tsx` falls back to `demoV2Data`. Use `npm run tauri:dev` for anything touching tasks, sessions, summary, cleanup, or commit.

## AI Provider Mocks (deterministic, no AI)

```powershell
$env:ADW_SUMMARY_PROVIDER="mock-success"   # or mock-fail, mock-timeout
$env:ADW_COMMIT_PROVIDER="mock-success"    # or mock-fail
```

## Architecture

### Backend (Rust, `src-tauri/src/`)

Layered by ADW capability, **not** by technical buckets:

- `commands/` — thin `#[tauri::command]` handlers. Validate args, call a service, map errors. **No business logic here.** Registered in `lib.rs` via `generate_handler!`.
- `repository/` (`status.rs`, `diff.rs`, `branch.rs`, `git_cli.rs`, `git_visualization.rs`), `cleanup/`, `summary/`, `commit/` — each is `service.rs` + `rules.rs` (+ `provider.rs`/`safety.rs`) owning behavior, testable without a Tauri window.
- `storage/` — SQLite (`rusqlite` bundled), `migrations.rs`, `session_store.rs`, `task_store.rs`, plus `session_*` modules. Owns all persistence.
- `models.rs` + `models/` — serde types shared over IPC.
- `error.rs` — `AppError { code, message, recoverable, details? }`, `#[serde(rename_all = "camelCase")]`. Constructors: `invalid_repository`, `repository_access`, `storage`, `validation`. Every command returns `Result<T, AppError>`.
- `codex_sessions.rs`, `codex_turns.rs`, `codex_path_mentions.rs`, `transcript_redaction.rs`, `turn_analysis.rs` — Codex session import + redaction pipeline.

Naming: `snake_case` modules/files; product-noun types (`Task`, `RepositoryStatus`, `FileChange`, `CleanupSuggestion`, `CommitSuggestion`). Avoid `Manager`/`Helper`/`Utils`.

### Frontend (React/TS, `src/`)

**Model-Presenter-React pattern** — the heart of `src/features/workspace/`:
- **Models** (`*Model.ts`, e.g. `reviewSessionModel.ts`, `factChainModel.ts`, `scopedDiffModel.ts`) are **pure functions** taking backend contract types and returning view models. No React, no side effects.
- **Presenters** (`*Presenter.ts`) format view models for display.
- **React components** (`V2*.tsx`) are presentational: receive view models + callbacks, render. No data fetching inside presentational components.
- **Hooks** (`use*.ts`) own async/IPC state and call typed Tauri wrappers in `src/lib/tauri/`.

`App.tsx` is the composition root: wires `useRepositoryWorkspace`, `useTasks`, `useSummary`, `useCleanup`, `useCommitSuggestion`, `useReviewSessions` hooks, calls `buildLiveV2Data(...)` to derive the `V2Data` view model, and passes it (plus `v2Copy[language]`) into `<V2Workbench>`. Falls back to `demoV2Data` in browser preview.

State rules (`.trellis/spec/frontend/state-management.md`): backend state fetched via hooks + typed wrappers; derived state via pure memoized functions; never persist full diffs/raw AI responses in frontend storage; sanitize restored selection ids against currently loaded data before applying.

### IPC contract (the boundary that must stay in sync)

`src/types/contracts.ts` (and `reviewSession.ts`) **mirror** Rust serde payloads. Rules:
- `camelCase` across the boundary (Rust structs use `#[serde(rename_all = "camelCase")]`).
- Any field added on one side **must** be added on the other in the same task. Update `.trellis/spec/shared/contracts.md` first or in the same patch.
- The full model family (AppHealth, RepositoryStatus, GitVisualization, FileChange, Task, TaskSnapshot, SummaryResult, CleanupSuggestion, CommitSuggestion, ReviewSession*, SessionTurn*, TurnAnalysisSnapshot, etc.) is enumerated in `.trellis/spec/shared/contracts.md` — read it before touching IPC types.

### Session review: two-layer progressive loading

Session loading is split into tiers — do **not** foreground-load deep data on Session entry:
- **fast** (`ReviewSessionSummary`): list/metrics/overview.
- **shell** (`ReviewSessionShell`): Session header, Turn timeline shells, file list, event_counts — but no full transcript/events/prompt/diffs.
- **deep** (`ReviewSessionTurnDetail`, `ReviewSessionFileDiff`, `ReviewSessionInsight`): loaded only on explicit Turn/file/insight selection or scoped retry.

Foreground user actions win over background preload. Background preload must be bounded, delayed, disposable (generation token to cancel when selection changes), and skip selected/binary/large/untracked/generated/debug/build-output files. See `useReviewSessions.ts` and `.trellis/spec/frontend/state-management.md`.

### i18n

Default language is **`zh`** (`App.tsx` falls back to `"zh"`); only `zh`/`en` supported. Three dictionaries:
- `src/lib/i18n/copy.ts` — legacy V1 status/timeline/changes/diff/bottom/summary/cleanup/commit copy.
- `src/lib/i18n/v2CopyZh.ts` / `v2CopyEn.ts` — V2 workbench copy, aggregated via `v2Copy` in `v2Copy.ts`. This is the active path.
- `src/types/view-models.ts` — display-copy tables on view models must follow the glossary too.

`.trellis/spec/frontend/glossary.md` is the **single source of truth** for V2 terminology tiers. When adding a term, decide its tier there first, then apply consistently in **both** dictionaries:
- **A-tier (keep English verbatim)**: Session, Turn, Git, Codex, Diff, base, head.
- **B-tier (translate)**: Agent→智能体, Prompt→提示词, Scope→范围, Insight→洞察, Commit→提交, Cleanup→清理, Snapshot→快照, Review→审查.
- **C-tier (compound proper nouns, keep English)**: Prompt Trace, Fact Chain, Context Pack.
- Evidence labels `Captured`/`Scanned`/`Assigned`/`Inferred`/`Known` are a **fixed taxonomy** — labels stay English in both dictionaries; only their descriptions translate. Never render raw internal strength values (`weak`, `manual`) in UI; go through evidence copy helpers.

Never hardcode English strings in components — route through `v2Copy[language]` / `copy[language]` or a model display-copy table. Recent work (`git log`) was specifically removing hardcoded English residue from i18n components.

### Styling

Tailwind + shadcn/ui base. Semantic theme tokens via CSS variables + Tailwind names: `bg-background`, `bg-panel`, `bg-subtle`, `border-border`, `text-muted-foreground`, `text-accent`, `text-success/warning/danger`. Status/risk go through shared primitives (`StatusBadge`) — no hard-coded status colors in feature components. Border radius ≤ 8px unless inherited from shadcn. Dark mode via `class` strategy. `cn()` helper in `src/lib/formatting/cn.ts`.

## Code size limits (hard, from AGENTS.md / backend quality spec)

Apply to **both** Rust and TS:
- function ≤ 50 lines · file ≤ 300 lines · nesting ≤ 3 · positional params ≤ 3 · cyclomatic complexity ≤ 10 · no magic numbers.

When something exceeds these, split by **product responsibility**, not into arbitrary `utils`/`helper` buckets.

## Trellis workflow (this repo's task system)

This project is Trellis-managed (see `AGENTS.md`, `.trellis/workflow.md`). Specs under `.trellis/spec/{backend,frontend,shared,guides}/` are the authoritative coding guidelines — read the relevant layer's `index.md` **before** writing code in that layer (the `trellis-before-dev` skill injects these). The SessionStart hook injects current task/developer/git state each session.

When the workflow state says `no_task`: pure Q&A is fine, but any implementation/code change is **path B — create a task** (`python ./.trellis/scripts/task.py create "<title>"`) unless the user explicitly says to skip (e.g. "just do it", "小修一下", "skip trellis"). Don't downgrade "it looks small" to an inline change on your own.

## When editing IPC or shared models

1. Update `.trellis/spec/shared/contracts.md` first or in the same patch.
2. Update the Rust model and the `src/types/*.ts` mirror together.
3. Update test fixtures / model display-copy tables.
4. Run `cargo test` (src-tauri) + `npm run typecheck` + `npm run lint` + `npm run build`.

## Platform note

Working shell is PowerShell on Windows. The Bash tool is also available (POSIX syntax). Prefer the dedicated file/search tools over shell `find`/`grep`. Temp profile dirs (`.tmp-*-profile*/`) and `.codegraph/` are gitignored local artifacts.
