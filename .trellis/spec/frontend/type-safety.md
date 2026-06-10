# Frontend Type Safety

TypeScript types are part of the IPC contract. Treat them as product contracts, not incidental UI shapes.

## Contract Types

Define frontend copies or generated bindings for:

- `RepositoryStatus`
- `FileChange`
- `FileDiff`
- `Task`
- `TaskSnapshot`
- `SummaryResult`
- `CleanupSuggestion`
- `CommitSuggestion`
- `AppError`

Keep field names stable and aligned with `.trellis/spec/shared/contracts.md`.

## Runtime Validation

Tauri command responses come from local Rust, but validation is still useful at boundaries that may evolve:

- Validate persisted or cached frontend preferences.
- Validate optional provider config read from user input.
- Validate imported/exported debug bundles when those are added.

If a validation library is introduced, centralize schemas under `src/types/` or `src/lib/validation/`.

## Type Rules

- Avoid `any`. Use `unknown` at boundaries and narrow it.
- Avoid broad type assertions on IPC responses.
- Use discriminated unions for async state and panel modes.
- Use literal unions for file status, cleanup action, task status, and risk severity.
- Prefer repo-relative paths in UI models when displaying files.

## Anti-Patterns

- Reusing backend error text as a TypeScript enum.
- Treating nullable data and loading state as the same condition.
- Passing raw JSON through multiple components without a typed model.
- Adding optional fields to avoid handling a required state transition.
