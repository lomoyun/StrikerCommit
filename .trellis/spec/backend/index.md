# Backend Development Guidelines

This project backend is the Tauri/Rust core for AI Development Workspace (ADW). It owns local-first repository analysis, task storage, cleanup analysis, deterministic Commit Plans, optional commit suggestions, and the IPC commands consumed by the React UI.

Requirements source:
- `docs/AI Development Workspace Overview.docx`
- `docs/MVP Plan.docx`
- `docs/PRD V1.docx`
- `docs/System Architecture.docx`
- `.trellis/tasks/06-10-docs-requirements-dev-tasks/prd.md`

## Runtime Boundary

Backend code must be treated as the trusted local engine:

- Git operations, filesystem scanning, SQLite persistence, cleanup safety checks, and AI provider calls belong in Rust.
- The frontend may request actions through typed Tauri commands, but it must not duplicate repository analysis logic.
- Backend APIs must be deterministic without AI. AI output is enhancement, not the only implementation path.

## Guidelines Index

| Guide | Description |
|-------|-------------|
| [Directory Structure](./directory-structure.md) | Rust module ownership and file layout |
| [Database Guidelines](./database-guidelines.md) | SQLite persistence, migrations, and transactions |
| [Error Handling](./error-handling.md) | Error taxonomy and IPC-safe failures |
| [Logging Guidelines](./logging-guidelines.md) | Local diagnostics without leaking secrets |
| [Quality Guidelines](./quality-guidelines.md) | Rust quality, tests, safety, performance |
| [Chat Harness](./chat-harness.md) | Agent interaction region streaming harness |

## Required Reading By Task

- Git status, diff, commit, cleanup, or path handling: read directory, error, logging, and quality guidelines.
- Task Timeline, snapshots, or persisted settings: read database and shared contract guidelines.
- AI Summary or Smart Commit: read error, logging, quality, and shared contract guidelines.
- Chat / agent interaction region / streaming LLM: read chat-harness, error, quality, and shared contract guidelines.

## Non-Negotiable Product Constraints

- Local-first: core workflows must work without a cloud service.
- Cross-platform: do not hard-code Windows-only or Unix-only path assumptions.
- Safe cleanup: no delete operation may happen without explicit confirmation and path boundary validation.
- Performance: repository status/diff scanning must be designed for 10000+ file repositories and measured when changed.
- Commit safety: Smart Commit may suggest changes, but real `git commit` requires an explicit user confirmation flow.
