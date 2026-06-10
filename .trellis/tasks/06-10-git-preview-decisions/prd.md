# Git Preview Decisions

## Goal

Add preview-level Git management decisions to ReviewSession so users can decide what should be included, excluded, reviewed, or cleaned up before committing, without executing dangerous operations.

## Requirements

- Add local UI state or view-model state for file review decisions:
  - `pending`
  - `keep`
  - `stage_candidate`
  - `ignore`
  - `delete_candidate`
  - `exclude_from_commit`
- Update Review Workspace file list to expose decisions.
- Update Cleanup tab to mark cleanup suggestions as preview decisions.
- Update Commit Plan when decisions change:
  - included files
  - excluded files
  - cleanup required count
  - ready/not-ready state
- Add preview modals or notices for:
  - stage selected files
  - delete candidates
  - commit plan
- No real Git command should run in this task.

## Acceptance Criteria

- [ ] User can change file review decisions in the UI.
- [ ] Commit Rail updates included/excluded counts from decisions.
- [ ] Delete/stage/commit actions produce preview-only confirmation UI.
- [ ] Cleanup pending blocks ready-to-commit state.
- [ ] `npm run lint` and `npm run build` pass.

## Out of Scope

- Real `git add`.
- Real file deletion.
- Real commit execution.
- Cross-session decision persistence.
