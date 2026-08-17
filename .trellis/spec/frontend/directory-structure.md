# Frontend Directory Structure

Organize the React app around ADW workbench capabilities. Keep shared UI primitives separate from product features.

## Expected Layout

```text
src/
  app/
    App.tsx
    routes.tsx
    providers.tsx
  features/
    workspace/
    timeline/
    changes/
    diff-viewer/
    summary/
    cleanup/
    commit-center/
    risk/
    terminal/
  components/
    ui/
    layout/
  lib/
    tauri/
    formatting/
    paths/
  types/
    contracts.ts
    view-models.ts
  styles/
    globals.css
```

## Ownership Rules

- `features/*` owns product screens and panel-specific components.
- `components/ui` contains shadcn/ui primitives and thin wrappers only.
- `components/layout` contains reusable workbench layout shells, resizable panes, tabs, and status bars.
- `lib/tauri` owns typed wrappers around Tauri `invoke`.
- `types/contracts.ts` mirrors backend IPC payloads and must stay aligned with `.trellis/spec/shared/contracts.md`.
- Large capability-specific IPC families may live in focused files such as `types/commitPlan.ts`; wrappers must import those types directly and keep the shared contract documented.

## Naming

- Components use `PascalCase.tsx`.
- Hooks use `useX.ts`.
- Feature folders use kebab-case matching product language, such as `commit-center` and `diff-viewer`.
- Avoid generic folders like `misc`, `common2`, `helpers`, or `new`.

## Anti-Patterns

- Duplicating Git status, diff, cleanup, or AI analysis rules in React.
- Placing all panels in one large `App.tsx`.
- Nesting UI cards inside UI cards for workbench sections.
- Creating a marketing landing page before the functional workspace.
