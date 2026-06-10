# Frontend Component Guidelines

ADW UI is a dense workbench. Components must optimize scanning, comparison, and repeated action.

## Visual Style

- Use Tailwind and shadcn/ui as the base system.
- Prefer compact panels, toolbars, tables/lists, tabs, and split panes.
- Cards are allowed for repeated items and modals, but do not make page sections look like floating marketing cards.
- Avoid oversized hero typography, decorative gradients, and ornamental backgrounds.
- Keep border radius at 8px or less unless inherited from shadcn/ui.

## Workbench Components

Expected component families:

- `StatusBar`: repository path, branch, scan status, provider status.
- `TimelinePanel`: task list, task status, task actions.
- `ChangeExplorer`: grouped Modified / Added / Deleted / Untracked files.
- `DiffViewer`: inline or side-by-side text diff with binary/large-file empty states.
- `InsightPanel`: project map and AI insight summaries.
- `BottomPanel`: Terminal / Summary / Cleanup / Commit / Risk tabs.
- `CommitCenter`: commit type, message editor, preview, and confirmation flow.

## Interaction Rules

- Destructive actions require explicit confirmation UI.
- Commit execution, if enabled, requires a preview and a separate confirm action.
- Long-running operations show progress or loading state without blocking unrelated UI.
- Empty states should say what is missing and what action resolves it.
- Error states must expose user-actionable recovery where possible.

## Props And Composition

- Props interfaces use explicit names such as `DiffViewerProps`.
- Components should receive view models, not raw backend responses when formatting is non-trivial.
- Keep data fetching out of presentational components.
- Prefer composition for toolbar actions and panel headers instead of boolean prop explosions.

## Accessibility

- Icon buttons need accessible labels or tooltips.
- Keyboard focus must be visible in lists, tabs, dialogs, and commit confirmation flows.
- Do not rely on color alone for file status or risk severity.

## Anti-Patterns

- Copying backend model field names directly into UI text without formatting.
- Using viewport-scaled font sizes.
- Letting dynamic labels resize fixed toolbars or pane headers.
- Showing raw stack traces or provider errors in normal user-facing panels.
