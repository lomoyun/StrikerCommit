# Frontend Quality Guidelines

Frontend quality is judged by whether the workbench stays usable while repository analysis, AI, cleanup, and commit workflows change underneath it.

## Required Patterns

- Build the functional workbench as the first screen.
- Keep panels stable in size; dynamic content must not resize core layout unexpectedly.
- Provide loading, empty, error, and degraded-AI states for each async panel.
- Use icons for toolbar buttons where a standard icon exists, with labels/tooltips.
- Keep text within containers on desktop and mobile-sized windows.
- Use repo-relative paths for display when possible.

## Testing And Verification

For UI changes, verify:

- The workbench renders without a selected repository.
- Repository status with Modified / Added / Deleted / Untracked groups is readable.
- Diff Viewer handles text diff, binary/unsupported diff, and no selection.
- Summary works in AI-success and fallback/degraded states.
- Cleanup delete action requires confirmation.
- Commit Center allows edit before any commit execution.

When automated tests are added, prefer component tests for panels and pure tests for formatting/grouping functions.

## Local Preview On Windows

On this workspace, `npm run dev` serves the already-built `dist/` directory through `scripts/serve-dist.mjs`. This avoids Vite dev server dependency scanning and HMR paths that can call blocked Windows child processes and fail with `spawn EPERM`.

Use this flow for browser checks:

```bash
npm run build
npm run dev
```

Use `npm run vite:dev` only when explicitly debugging Vite HMR behavior. If `vite:dev` fails with `spawn EPERM`, do not keep retrying it; use the static preview flow above.

## Forbidden Patterns

- Marketing hero pages as the MVP entry point.
- Decorative gradient/orb backgrounds that reduce information density.
- Cards nested inside cards for the main workbench.
- Raw stack traces in user-facing UI.
- Real cleanup or commit actions bound to a single click.
- Hard-coded absolute paths in fixtures or display logic.

## Review Checklist

- Does this UI support the Task -> Diff -> Summary -> Cleanup -> Commit workflow?
- Is the frontend delegating Git/filesystem/AI logic to Rust?
- Are destructive actions confirmation-gated?
- Are empty and error states clear?
- Does the layout remain stable under long paths, many files, and long commit messages?

## Delivery Notes

When a task lands a user-visible workflow, add a short product description and usage guide before finishing the task. The notes can live in the task PRD for small changes or in `docs/` for workflows users need to try manually.
