# Session Turn Timeline

## Product Description

Session Turn Timeline turns an agent development session into a reviewable sequence of interactions.

Instead of showing a session as one flat list of changed files, ADW now models it as:

```text
Session
  -> Turns / Interactions
    -> User summary
    -> Agent summary
    -> Commands
    -> Changed files linked to this turn
  -> All session files
  -> Diff / Cleanup / Risk / Commit Plan
```

The goal is to let a reviewer answer:

- What did the user ask in each step?
- What did the agent do in response?
- Which commands were run?
- Which files are linked to that turn?
- Is this turn safe to keep, exclude, or split into a commit?

## How To Use

1. Open a repository.
2. Create a manual activity or import the latest Codex session.
3. Click an Activity in the left panel.
4. In the center Review Workspace, use the `Turns` strip:
   - `All` shows the whole session.
   - `Turn N` filters the file list to files linked to that interaction.
5. Select a file under the filtered Review Files list.
6. Review the scoped diff in unified or side-by-side mode. Persisted sessions use captured turn diff snapshots when available.
7. Open the Insight tabs to review Summary, Cleanup, Risk, and Commit information for the current scope.
8. Use the Turn Scope panel above the file groups to inspect the selected turn's conversation summary, command list, scoped risk, and commit scope.
9. Click `Show turn details` to expand full metadata for the selected turn, including all captured commands and scoped files.

## Compact Review Layout

The workspace now prioritizes the central review and diff area:

- The app opens in Chinese and light mode by default. Users can switch to English and dark mode from the top toolbar.
- The right rail combines Insight and Commit into one tabbed panel, so the diff area is not squeezed by two permanent side panels.
- The Activities list uses compact cards for session selection and keeps detailed review context in the center workspace.
- The Turns rail supports arrow scrolling, visible horizontal scrollbar dragging, and mouse drag-to-scroll.
- `Session scope` shows a compact summary by default. Detailed risks, commands, transcript excerpts, and scoped files stay behind the details expander.
- Selecting a single Turn switches the workspace into that turn scope and automatically expands the turn details panel.

## Feature Details

### Feature Detail Matrix

#### 1. Activity Session

Product purpose:

- Make one agent development session reviewable as a first-class Activity.
- Help the user answer: this work belongs to which repository, branch, commit range, and agent source?

Data source:

- `ReviewSessionSummary` for the list view.
- `ReviewSessionDetails` after an Activity is selected.
- Git snapshots captured by the Rust backend.
- Optional Codex session metadata imported from local JSONL files.

UI behavior:

- Activity cards stay compact and show only the operational signals needed for selection: title, source, branch, head, file count, turn count, additions/deletions, and status.
- Selecting a card replaces the Review Workspace scope with that persisted session.
- The card should not expose raw transcript content.

User actions:

- Select an Activity.
- Refresh a session snapshot.
- Import the latest Codex session for the current repository.
- Fall back to a manual Activity when no Codex session can be matched.

Empty and error states:

- No repository selected: show the project-open state.
- No matching Codex session: keep manual Activity creation available.
- Invalid repository: show a recoverable repository error instead of creating partial rows.

Acceptance points:

- A selected Activity loads the correct repository path, branch, changed files, and turns.
- `turnCount` in the list matches the detail payload.
- Manual and Codex sessions use the same Review Workspace rendering path.

#### 2. Turn Timeline

Product purpose:

- Turn a flat session into ordered user-agent interactions.
- Let the reviewer isolate "what changed because of this specific conversation round".

Data source:

- `SessionTurn[]` on `ReviewSessionDetails`.
- For live/demo sessions, a generated turn model from current workspace state.

UI behavior:

- The strip always includes `All` followed by `Turn N` cards.
- `All` means full session scope.
- A selected Turn narrows file list, diff, cleanup, risk, and commit counts to that turn's files.
- Cards should remain concise: index, summaries, file count, command count, status.

User actions:

- Click `All` to inspect the whole session.
- Click `Turn N` to inspect one interaction.
- Use the selected turn as a temporary review scope without mutating Git.

Empty and error states:

- No turns: render an `All` scope and keep review files visible.
- Turn has no attributed files: show the turn metadata, but the file/diff area should show an empty scoped state.
- Selected file falls outside the turn: hide that diff and prompt the user to choose a scoped file.

Acceptance points:

- Switching turns changes the visible review files.
- Switching turns changes Cleanup/Risk/Commit scope counts.
- Switching back to `All` restores the full session.

#### 3. Turn Scope Panel

Product purpose:

- Give the reviewer enough context to judge one turn without opening a raw chat transcript.
- Connect conversation summary, commands, changed files, risk, and commit scope in one compact panel.

Data source:

- Selected `SessionTurn`.
- Scoped files from `turnScopeModel`.
- Scoped cleanup/risk/commit calculations.
- Optional `TurnAnalysisSnapshot`.
- Optional bounded `TurnTranscriptEntry[]`.

UI behavior:

- Compact state shows title, counts, summaries, top commands, risk, and commit scope.
- Expanded state shows full summaries, redacted transcript excerpts, local-rule analysis snapshot, command history, and scoped file table.
- Transcript excerpts are review hints, not a complete chat UI.

User actions:

- Expand or collapse `Show turn details`.
- Use command/file/risk details to decide whether to keep reviewing the turn or split the work.

Empty and error states:

- No selected turn: show session-level scope summary.
- No commands: show the turn without a command list.
- No transcript: omit transcript section instead of showing a blank block.
- No analysis snapshot: rely on live scoped risk and commit counts.

Acceptance points:

- The panel clearly distinguishes `Session scope` from `Turn N`.
- Expanded details never expose unredacted sensitive-looking tokens.
- The panel does not execute cleanup or commit actions.

#### 4. Review Files

Product purpose:

- Show which files are part of the selected review scope and how they are classified.
- Preserve existing review grouping while making turn-level attribution visible.

Data source:

- `reviewFiles[]` from the session detail.
- `SessionTurn.changedFiles[]`.
- Current repository `FileChange[]` for live state.

UI behavior:

- Keep four groups: Task Files, Related Files, Ignored / Debug, Untracked / Temp.
- In `All`, show all review files.
- In a selected Turn, show only files whose paths belong to that turn.
- File rows should keep path, status, additions, deletions, and optional attribution reason.

User actions:

- Click a file to load its diff.
- Use review decisions to include, ignore, or inspect files for commit planning.

Empty and error states:

- No scoped files: show a clear empty state for the selected turn.
- File is binary or too large: keep metadata visible and let the diff pane show a warning.

Acceptance points:

- File filtering follows the selected Turn.
- File path comparison is stable for repo-relative paths.
- Out-of-scope files do not keep stale diffs visible.

#### 5. Diff Workspace

Product purpose:

- Let the user inspect exactly what changed in the selected scope.
- Prefer persisted turn snapshots when available so old session review is not fully dependent on current working tree state.

Data source:

- Current selected `FileDiff`.
- `TurnFileChange.diffSnapshot.diff` when available.
- Diff warning metadata for binary, too large, unavailable, or skipped snapshots.

UI behavior:

- Support `Unified` and `Side by Side`.
- Show a scoped file strip when a Turn is selected.
- Prefer the persisted turn diff snapshot over the live selected diff for that turn/file.
- Side-by-side mode separates removed lines into the before column and added lines into the after column.

User actions:

- Switch diff mode.
- Select another scoped file.
- Return to `All` if they need full-session context.

Empty and error states:

- No diff selected: ask the user to select a file.
- Selected diff outside turn scope: show a scoped empty state.
- Snapshot missing: fall back to live diff if valid and show source/warning when needed.

Acceptance points:

- Side-by-side columns are not mirrored.
- A persisted turn snapshot can render even when it differs from the current selected diff.
- Binary/large/unavailable diffs do not break the workspace.

#### 6. Cleanup Suggestions

Product purpose:

- Surface files that should be reviewed before commit, especially temporary, debug, generated, or untracked artifacts.
- Keep cleanup advisory; do not delete files automatically.

Data source:

- Existing cleanup analysis from repository facts.
- Scoped file paths from the selected Turn.

UI behavior:

- In `All`, show cleanup candidates for the whole session.
- In a selected Turn, show only cleanup candidates whose paths intersect that turn.
- The panel should explain category, recommended action, reason, and confirmation requirement.

User actions:

- Review cleanup candidates.
- Adjust include/ignore decisions through review file controls.
- Use suggestions to refine the Commit Plan.

Empty and error states:

- No cleanup in scope: show a positive empty state.
- Cleanup references a file outside the selected Turn: hide it until `All` or the relevant Turn is selected.

Acceptance points:

- Cleanup count changes when the selected scope changes.
- Delete remains a suggestion requiring explicit confirmation outside this feature.
- Cleanup suggestions do not mutate the filesystem.

#### 7. Risk

Product purpose:

- Provide a deterministic local signal for whether the selected scope is safe to commit or needs more review.

Data source:

- Repository status and diff metadata.
- Scoped file paths.
- `TurnAnalysisSnapshot.risk_reasons` when persisted.
- Live local-rule risk calculations for current workspace state.

UI behavior:

- Show risk score/level and concrete reasons.
- Filter file-related reasons by selected scope.
- Keep session-level summary available when `All` is selected.

User actions:

- Inspect risk reasons.
- Use related files to decide where to review next.
- Switch to `All` to understand whether the risk is local to one turn or global to the session.

Empty and error states:

- No scoped risk: show low/no-risk state.
- Risk reason has no related file: keep it visible only when it applies to the whole scope.

Acceptance points:

- Risk is computed from local facts and persists as metadata when captured.
- Risk display follows selected Turn scope.
- Risk does not block UI usage; it informs review.

#### 8. Commit Plan

Product purpose:

- Convert review decisions and scope into a clear "what would I commit" preview.
- Help users split commits by interaction when useful.

Data source:

- Scoped review files.
- Cleanup exclusions.
- Local commit suggestion rules.
- Optional `TurnAnalysisSnapshot` commit preview fields.

UI behavior:

- Show commit type, message, included count, excluded count, score/confidence, and warnings.
- In `All`, summarize the full session commit scope.
- In a selected Turn, summarize only files linked to that turn.
- Real commit execution remains outside this feature and requires a separate confirmation flow.

User actions:

- Review included/excluded counts.
- Edit or copy the suggested message where the UI supports it.
- Decide whether to commit full session or split by Turn.

Empty and error states:

- No included files: show that the current scope has nothing ready to commit.
- Cleanup exclusions: explain why files are excluded.

Acceptance points:

- Commit counts change with selected Turn scope.
- Commit preview never runs `git commit`.
- Risk and cleanup warnings feed into commit readiness.

#### 9. Session And Git Mapping

Product purpose:

- Bind agent work to real repository facts so the dashboard is not just a static chat viewer.

Data source:

- Repository path selected by the user.
- Git branch/head/dirty snapshot from backend.
- Codex local session metadata when available.
- Persisted `agent_sessions`, `review_sessions`, `git_snapshots`, and turns.

UI behavior:

- Imported and manual sessions appear in the same Activity list.
- A session should expose branch/head/source metadata clearly enough for review.
- The UI must tolerate branch/head drift between original capture and current refresh.

User actions:

- Open a project folder.
- Import latest Codex session.
- Create manual Activity.
- Refresh Activity after more external agent work.

Empty and error states:

- No Codex match: allow manual session creation.
- Git repo unreadable: fail before creating partial session records.
- Session exists but current working tree changed: show current snapshot as distinct from captured snapshot.

Acceptance points:

- Session-to-Git mapping survives list/detail round trip.
- Refresh appends turn metadata instead of replacing the whole activity history.
- Codex import never reads credentials.

### Activity List

The left Activity list is the entry point for persisted agent work. Each item shows:

- session title,
- agent source such as `manual`, `codex`, or `live`,
- branch and head commit,
- changed file count,
- turn count,
- additions and deletions,
- review status.

Selecting an Activity loads its persisted `ReviewSessionDetails` into the workspace.

### Session And Git Mapping

Every review session is tied to one repository path and one captured Git snapshot.

Stored metadata includes:

- repository path,
- branch at capture time,
- base or current head commit,
- dirty state,
- changed file metadata,
- source agent metadata,
- turn metadata.

The backend stores metadata only. Raw diffs, full transcripts, and credentials are not persisted in this MVP.

### Turn Timeline

The Turn strip represents one session as ordered interactions.

Each turn contains:

- turn index,
- user message summary,
- agent response summary,
- command metadata,
- changed file attribution,
- status.

The `All` card keeps the full session scope. Clicking a turn narrows the workspace to that turn.

### Turn Scope Panel

The Turn Scope panel sits above the file groups and gives the selected scope a compact review summary.

It shows:

- scope title: `Session scope` or `Turn N`,
- file count and command count,
- additions and deletions for the current scope,
- cleanup candidate count,
- scoped risk score,
- user and agent summaries for the selected turn,
- up to four captured commands,
- scoped risk reasons,
- commit included/excluded counts.

This lets the reviewer judge one interaction without switching between the Timeline, file list, and Insight tabs.

The panel also has an expandable details section. It shows:

- full user and agent summaries,
- bounded, redacted transcript excerpts when they were imported from the agent session,
- persisted turn analysis with local risk, verification, and commit preview,
- command history with status, exit code, and output summary when available,
- scoped file table with status, additions, deletions, and attribution reason.

This is still a metadata view, not a raw transcript dump. Sensitive-looking tokens are replaced with `[redacted]` and marked in the UI.

Turn analysis is generated by local deterministic rules. It previews risk, verification, and commit scope only; it never runs cleanup or `git commit`.

### Review Files

Review Files are filtered by the selected scope.

The list keeps the existing review groups:

- Task Files,
- Related Files,
- Ignored / Debug,
- Untracked / Temp.

When a turn is selected, each file can show the attribution reason, such as `current git status`, `mentioned in command`, or `Snapshot refreshed`.

### Diff Workspace

The diff viewer stays connected to the selected scope and selected file.

Supported modes:

- `Unified`,
- `Side by Side`.

When a turn is selected, the diff header and quick file strip only show files linked to that turn. If a persisted `diffSnapshot` exists for the file, the viewer prefers that captured snapshot over the current selected diff. If the previously selected diff is outside the selected turn, the viewer shows a scoped empty state and asks the user to select a file from the current turn.

Side-by-side mode separates removed lines into the before column and added lines into the after column. Live reviews can still fall back to the current working-tree diff until a session snapshot is persisted.

### Insight Scope

The right Insight rail receives the current review scope:

- `Session scope` when `All` is selected,
- `Scoped to Turn N` when a turn is selected.

The scope is used by:

- Cleanup: filters cleanup candidates to scoped files.
- Risk: filters risk reasons whose `relatedFiles` intersect scoped files.
- Commit: counts included and excluded files for scoped files.

Summary remains session-level because the current summary provider returns one result for the repository snapshot.

### Commit Plan

The Commit tab remains a preview surface. It shows:

- suggested commit message,
- confidence score,
- included file count,
- excluded file count.

Real commit execution is still confirmation-gated outside this timeline feature.

### Manual And Codex Sessions

Manual sessions generate synthetic turns so the UI has the same shape as imported agent sessions.

Codex sessions are parsed from local JSONL metadata when available. The parser extracts:

- user summaries,
- assistant summaries,
- command metadata,
- path-like file mentions.

If no reliable file attribution is found, the current Git changes are preserved under an `Unassigned Changes` turn.

## Implemented MVP Behavior

- `ReviewSessionDetails` now includes `turns`.
- `ReviewSessionSummary` now includes `turnCount`.
- Manual sessions get a synthetic `Manual session created` turn.
- Session refresh appends a `Snapshot refreshed` turn.
- Codex import parses local session JSONL into turn summaries, command metadata, and touched file paths when available.
- If file attribution is uncertain, changed files fall back to an `Unassigned Changes` turn.
- Review Workspace supports `All` and per-turn scope filtering.
- The selected Turn Scope panel shows user summary, agent summary, commands, scoped file stats, scoped risk, and commit included/excluded counts.
- `Show turn details` expands all captured command and scoped file metadata for the selected turn.
- Imported Codex turns can include bounded, redacted transcript excerpts behind the explicit details expander.
- Each turn can include a persisted `analysisSnapshot` with risk score, risk reasons, verification suggestions, and commit preview metadata.
- Diff Viewer now respects the selected turn scope and does not keep showing an unrelated global diff.
- Persisted turn files can carry bounded `diffSnapshot` metadata captured at session creation or refresh time.
- Cleanup, Risk, and Commit panels respond to the selected scope.
- Side-by-side diff no longer mirrors the same content in both columns.
- Frontend regression coverage verifies turn-scoped cleanup, risk, and commit counts.
- Frontend regression coverage verifies that an out-of-scope selected diff is hidden for a selected turn.

## MVP Limits

- Imported/manual turns can store captured working-tree diff snapshots, but agent-authored historical patch reconstruction is still best-effort.
- Diff snapshots are skipped for turns with too many files, and binary/large diffs keep warning metadata instead of full text.
- Codex transcript parsing is conservative. The UI only receives bounded, redacted excerpts, not the full raw JSONL transcript.
- File attribution is best-effort; uncertain files are preserved through fallback instead of being guessed.
- Turn-level analysis snapshots are local-rule previews. They are not AI-generated and do not execute cleanup or commit actions.

## Next Steps

- Improve historical patch reconstruction from agent event streams.
- Add optional raw transcript drawer with stronger redaction controls and explicit user opt-in.
- Add UI tests for scope switching and Insight filtering.
