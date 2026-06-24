# Overview Relationship Navigator

## Background

Overview should be the cockpit that shows the whole Git -> Session -> Turn -> File relationship. If the relationship view is static, it becomes decoration. It should become a navigation surface into the review context.

## Product Goal

Turn Overview relationship summary into a context-aware navigator:

```text
Click Git node     -> Changes / Git Tree
Click Session node -> Session Header
Click Turn node    -> Session Turn
Click File node    -> File impact / Diff
```

## Mandatory Pre-Execution Validation Gate

Before implementation, validate:

1. Product implementation target: restate how Overview should act as a navigator instead of a static diagram.
2. Current implementation audit: inspect current Overview relationship component, file impact panel, session flow panel, and navigation state.
3. Gap assessment: mark which nodes are currently clickable, which preserve context, and which are only visual.
4. Task evaluation: confirm dependency on ReviewContext and whether this task should wait for it.
5. Execution decision: record the exact node click behaviors before editing code.

## Scope

- Relationship node view model with target ReviewContext.
- Click handlers for Git, Session, Turn, and File nodes.
- Context-aware highlight when returning to Overview.
- File impact area changed toward read-only heatmap behavior.

## Subtasks

- Task 5.1 Refactor RelationshipOverview node data.
- Task 5.2 Convert Overview file impact into heatmap summary.
- Task 5.3 Add relationship node navigation and target highlight.
- Task 5.4 Align Overview with global ReviewContext.

## Acceptance Criteria

- Overview can deep-link into Git, Session, Turn, and File review locations.
- Overview does not duplicate Session scoped file operations.
- The current review object can be reflected in Overview.
- The relationship view remains simple and does not become a complex network graph.

## Out of Scope

- Full Git graph redesign.
- Commit Proposal generation.
- Backend persistence.

## Validation

- `npm run build`
- `npm run lint`
- Manual smoke at 1440px, 1680px, and 1920px if practical.
- Screenshot review for layout density and non-overlap.
