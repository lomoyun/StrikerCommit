# Review Session UI Binding

## Goal

Change the V2 workbench so Activities, Review Workspace, Insight, and Commit Rail read from ReviewSession instead of scattered task/git/summary/cleanup/commit objects.

## Requirements

- Replace direct UI consumption of the older V2Data model with ReviewSession where practical.
- Activities should list ReviewSession activity metadata.
- Review Workspace should render ReviewFile groups and selected file details.
- Insight tabs should read summary, cleanup, risk, and commit sections from ReviewSession.
- Commit Rail should read CommitPlan:
  - included files
  - excluded files
  - commit message
  - checklist
  - readiness state
- Preserve Web Demo Mode.
- Preserve Desktop live data flow through existing hooks.
- Do not add real Git write operations.

## Acceptance Criteria

- [x] UI still renders in browser preview with Demo Mode.
- [x] UI shows session/git binding details: branch, base commit, current head, dirty status, changed file count.
- [x] Review file groups reflect ReviewSession classification.
- [x] Commit Rail shows included/excluded file counts.
- [x] Insight Risk tab shows ReviewSession risk reasons.
- [x] `npm run lint`, `npm run build`, and static preview HTTP 200 pass.

## Out of Scope

- Persistent session browser.
- Real stage/commit/delete execution.
- Full command history capture beyond available session metadata.
