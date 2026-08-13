# Legacy UI Boundary

## Purpose

V2.1 keeps historical UI files for later discussion while preventing new product work from depending on disconnected surfaces. This document is the source of truth for the boundary; it does not authorize deletion.

## Active Entry

`src/main.tsx -> src/app/App.tsx -> V2Workbench` is the only product entry. Files in the inventory below are unreachable from that import graph unless explicitly noted.

## Legacy Inventory

| Surface | Files | Status | Replacement / Rule |
|---------|-------|--------|--------------------|
| Task Timeline | `src/features/timeline/TimelinePanel.tsx` | unreachable | Task remains optional Session grouping; do not restore a top-level Task Timeline. |
| V1 bottom analysis | `src/features/workspace/BottomPanel.tsx`, `src/features/summary/SummaryPanel.tsx`, `src/features/cleanup/CleanupPanel.tsx`, `src/features/commit/CommitPanel.tsx` | unreachable | Use V2 SideRail and Commit Prep. |
| V1 workbench shell | `src/features/changes/ChangeExplorer.tsx`, `src/features/diff-viewer/DiffViewer.tsx`, `src/features/workspace/InsightPanel.tsx`, `src/features/workspace/StatusBar.tsx` | unreachable | Use V2 workspace components. |
| Superseded V2 navigation | `src/features/workspace/V2ActivityBar.tsx` | unreachable | Use `V2TopBar` with stable internal view ids. |
| Superseded V2 panels | `src/features/workspace/V2CommitRail.tsx`, `src/features/workspace/V2GitBoard.tsx` | unreachable | Use `WorkspaceChanges` and `WorkspaceOverview`. |

`src/features/workspace/V2InsightRail.tsx` remains active through `V2SideRail`; it is not legacy despite the historical name.

## Dependency Rule

- New V2.1 code must not import anything in the inventory.
- Existing legacy-to-legacy imports may remain until a separately reviewed deletion task.
- Shared hooks, Tauri wrappers, models, and UI primitives are not legacy merely because an old component uses them.
- Any reactivation, migration, or deletion requires a later product decision.

Run `node scripts/check-legacy-ui-boundary.mjs` to verify the active source graph does not reach inventory files.
