# Frontend Development Guidelines

The frontend is the React/TypeScript workspace UI for AI Development Workspace (ADW). It should feel like a modern IDE plus AI workspace, not a marketing site.

Requirements source:
- `docs/UI Design Layout.docx`
- `docs/PRD V1.docx`
- `docs/MVP Plan.docx`
- `.trellis/tasks/06-10-docs-requirements-dev-tasks/prd.md`

## Product UI Boundary

Frontend owns presentation, interaction state, and user confirmation flows. It must not own Git, filesystem cleanup, SQLite persistence, or AI provider logic. Those belong to the Tauri/Rust backend.

## Guidelines Index

| Guide | Description |
|-------|-------------|
| [Directory Structure](./directory-structure.md) | React feature and app layout |
| [Component Guidelines](./component-guidelines.md) | Workbench components, shadcn/ui, Tailwind rules |
| [Hook Guidelines](./hook-guidelines.md) | Tauri command hooks and async state |
| [State Management](./state-management.md) | Workspace state categories and ownership |
| [Type Safety](./type-safety.md) | TypeScript and IPC model rules |
| [Quality Guidelines](./quality-guidelines.md) | Frontend verification, UX, and forbidden patterns |
| [Glossary](./glossary.md) | UI terminology tiers (zh/en) and dictionary consistency rules |

## Workbench Screen Contract

After a repository is selected, the ADW workbench is split into four top-level views:

- Overview: Git status, Session/Turn flow, file impact, and relationship overview.
- Review: Session list, current Session header, vertical Turn timeline, scoped file list, Diff Viewer, and AI Insight. The stable internal view value remains `session`.
- Commit Prep: grouped Git files, Diff Viewer, risk/test context, and Commit Plan. The stable internal view value remains `changes`.
- Agent: contextual assistant entry. The stable internal view value remains `agent`.

Every view keeps the shared top status bar and bottom terminal/status area. Use top navigation for `Overview | Review | Commit Prep | Agent`; do not introduce a marketing page before the functional workspace.

Before repository selection, render an explicit entry state instead of synthetic workspace data. Browser preview may opt into Demo, but desktop repository failures must never fall back to Demo implicitly.

Do not build a landing page as the primary experience.

## Required Reading By Task

- Layout or visual work: read directory, component, state, and quality guidelines.
- IPC or Tauri command use: read hook, type-safety, and shared contract guidelines.
- Summary/Cleanup/Commit panels: read component, state, hook, and type-safety guidelines.
