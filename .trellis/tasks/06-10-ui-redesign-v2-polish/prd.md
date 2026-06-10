# UI Redesign V2 Polish

## Goal

Adjust the existing V2 workbench so it visually and structurally matches `docs/ui1.png` more closely: dense IDE-style layout, explicit activity rail, focused review workspace, tabbed insight panel, dedicated commit rail, and integrated terminal.

## Requirements

- Add a 48px left Activity Bar with icon entries for Activities, Diff, Files, Git, Code, and Settings.
- Change the main layout to: Activity Bar + Activities + Review Workspace + Insight + Commit Rail, with a collapsible terminal at the bottom.
- Make Activities cards denser with time, file count, diff stats, status badge, and selected state.
- Rebuild Review Workspace as task header + toolbar + left file groups + right diff pane.
- File groups must be Task Files, Related Files, Ignored / Debug, and Untracked / Temp.
- Keep Unified / Side by Side diff switching and add a file path bar plus floating diff action buttons.
- Convert Insight into tabs: Summary / Cleanup / Risk / Commit.
- Add a dedicated Commit Rail with commit type, scope, message, extended description, score, checklist, and preview actions.
- Make expanded Terminal look like an integrated IDE terminal with toolbar controls and command output.
- Tune dark theme variables and panel styling toward the reference image.
- Keep English/Chinese copy coverage for new static labels.
- Keep Web preview Demo Mode and Desktop live-data behavior.
- Keep dangerous actions preview-only; do not execute real stage/delete/commit/open/reveal operations.

## Acceptance Criteria

- [x] Overall structure is closer to `docs/ui1.png`: activity rail, activity list, center review, right insight, far-right commit, bottom terminal.
- [x] Activities, Review Workspace, Insight tabs, Commit Rail, and expanded Terminal are visible and stable.
- [x] English/Chinese switching covers newly added labels.
- [x] Dark/Light theme still switches.
- [x] Demo Mode works in static Web preview.
- [x] Dangerous actions only show preview/safety messages.
- [x] `npm run lint`, `npm run build`, and `cargo test --manifest-path src-tauri\Cargo.toml` pass.

## Definition of Done

- Components remain split under `src/features/workspace`.
- No backend IPC contract or database schema changes.
- No new dependencies.
- Static preview is reachable.

## Technical Approach

- Reuse the existing V2 view model and hooks.
- Extend `v2Copy` with Activity Bar, tabbed Insight, Commit Rail, and terminal labels.
- Add focused components instead of growing one large workbench file.
- Use Tailwind and CSS variables for visual tuning.

## Decision (ADR-lite)

**Context**: V2 already had the core workflow but was visually too far from the supplied reference.

**Decision**: Iterate on the current V2 component set instead of replacing the data layer.

**Consequences**: The UI moves closer to the reference quickly while keeping Demo/Live data behavior intact. Real Git stage/commit/delete remains out of scope.

## Out of Scope

- Real `git add`, `git commit`, or file deletion.
- New backend commands, SQLite migrations, or agent hooks.
- Full file-system tree browsing.
- Pixel-perfect replication of the annotation labels in the image.

## Verification

- [x] `npm run build`
- [x] `npm run lint`
- [x] `cargo test --manifest-path src-tauri\Cargo.toml`
- [x] Static preview HTTP 200 at `http://127.0.0.1:1420/`
