# Shared Development Guidelines

Shared guidelines apply across the Rust backend and React frontend.

## Guidelines Index

| Guide | Description |
|-------|-------------|
| [Contracts](./contracts.md) | Tauri IPC models, destructive action contracts, AI fallback semantics |

## When To Read

Read these guidelines for any task that changes:

- Rust models returned through Tauri commands,
- TypeScript IPC types,
- Task, repository, diff, cleanup, summary, or commit suggestion payloads,
- destructive action flows such as delete or real commit execution,
- AI fallback behavior.
