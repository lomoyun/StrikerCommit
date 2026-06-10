# Frontend Hook Guidelines

Hooks coordinate UI state with Tauri commands. They should not hide product rules that belong in backend services.

## Hook Categories

- `useRepositoryStatus`: opens or refreshes selected repository status.
- `useFileDiff`: loads diff for a selected file.
- `useTasks`: lists, creates, updates, and archives local tasks.
- `useSummary`: requests AI or rule-based summary.
- `useCleanup`: loads cleanup suggestions and dispatches confirmed actions.
- `useCommitSuggestion`: requests commit type/message/split suggestions.

## Data Fetching Rules

- Wrap Tauri `invoke` calls in typed functions under `src/lib/tauri/`.
- Hooks call typed wrappers, not raw `invoke`.
- Represent async state explicitly: `idle`, `loading`, `success`, `error`.
- Preserve stale data during refresh when it improves workbench continuity.
- Cancel or ignore outdated requests when the selected repository, task, or file changes.

## Error Handling

- Hooks should preserve backend error codes.
- UI components decide display copy, but must not discard `recoverable` or `details` fields.
- AI provider failures should surface as degraded summary/commit state, not a broken workbench.

## Naming And Return Shape

Return objects should be predictable:

```text
{
  data,
  status,
  error,
  refresh,
  mutate/action functions
}
```

Avoid returning positional arrays except for tiny local UI hooks.

## Anti-Patterns

- Calling raw Tauri `invoke` from components.
- Hiding destructive operations behind a hook method that does not require confirmation input.
- Storing global workspace state inside unrelated feature hooks.
- Retrying write operations automatically without user intent.
