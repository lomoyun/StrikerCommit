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

## Workspace View Architecture

The ADW workbench is organized into four top-level views. Do not collapse these responsibilities back into one page:

- `Overview`: project cockpit for Git status, Session/Turn flow, file impact, and the Git Repository -> Session -> Turn -> File relationship.
- `Review`: detailed agent review workspace with compact Session list, vertical Turn timeline, scoped file list, Diff Viewer, and AI Insight. Its internal view id remains `session`.
- `Commit Prep`: focused Git change review with grouped files, full Diff Viewer, risk/test context, and Commit Plan. Its internal view id remains `changes`.
- `Agent`: contextual assistant surface. Its internal view id remains `agent`.

Use URL query state such as `?view=overview`, `?view=session`, and `?view=changes` plus local UI persistence for selected view, selected Turn, theme, language, and panel preferences. Keep backend data as the source of truth; the frontend may only derive view models and UI preferences.

### Convention: Workspace Entry State

The workbench entry is a six-state discriminated union: `unselected | loading | error | empty | live | demo`.

- Only `live` and `demo` render the complete workbench.
- Browser preview may select Demo by default.
- Desktop errors render the structured error and recovery actions; they never substitute Demo data.
- Empty means the repository and Session list both loaded successfully but neither has reviewable content.

### Convention: Vertical Turn Timeline

**What**: Turn navigation uses a vertical timeline/list in Session and Overview contexts.

**Why**: Horizontal Turn cards compress summaries, file counts, status, and risk markers until the Agent execution sequence becomes hard to scan.

**Good**:
```tsx
<TurnTimeline
  selectedTurnId={selectedTurnId}
  turns={reviewSession.turns}
  onSelectTurn={setSelectedTurnId}
/>
```

**Bad**:
```tsx
// Do not squeeze every Turn into one horizontal strip.
<div className="flex overflow-x-auto">{turns.map(renderTinyTurnCard)}</div>
```

### Convention: Semantic Theme Tokens

Use semantic tokens for workbench surfaces and states. Components should reference tokens through Tailwind names such as `bg-background`, `bg-panel`, `bg-subtle`, `border-border`, `text-muted-foreground`, `text-accent`, `text-success`, `text-warning`, and `text-danger`.

Avoid hard-coded status colors inside feature components except for rare one-off visualizations. Status and risk should normally go through shared UI primitives such as `StatusBadge`.

### Convention: Attribution Evidence Language

Git, Session, Turn, File, and commit-proposal relationships must show the evidence source instead of implying stronger proof than the system has.

- `Captured`: recorded by a session snapshot or concrete runtime capture.
- `Scanned`: inferred from imported Codex/session files or workspace scan metadata.
- `Assigned`: manually chosen by the user; useful for workflow organization, but not proof of the original execution branch.
- `Inferred`: derived from surrounding context and should expose a follow-up action when possible.

Use the shared evidence copy helpers for labels and descriptions. Do not render raw internal strength values such as `weak`, `manual`, or `captured` directly in user-facing UI.

### Convention: Task And Session

- Task is an optional user goal used to group Sessions.
- Session is the primary review object and remains directly selectable.
- Do not add a Task Timeline top-level view. Unknown Session ownership stays ungrouped; never infer Task ownership from the currently selected Task.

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
