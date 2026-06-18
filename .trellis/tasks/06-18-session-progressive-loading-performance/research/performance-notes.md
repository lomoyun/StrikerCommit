# Session Progressive Loading Performance Notes

## Large Session Scenario

Use this scenario for manual smoke with `ADW_PREVIEW_PORT=1421 npm run dev` or a desktop runtime:

- 100 review sessions in the session list.
- One selected session with 100 turns.
- 500 changed files across modified, added, deleted, and untracked states.
- At least one large text diff, one binary/unavailable diff, and one deleted-file diff.
- Long prompt and AI output text stored only behind deep/scope requests.

## Current Automated Evidence

- Overview restore is list-first: `useReviewSessions.refresh` calls only `listReviewSessions` and picks a selected id from persisted preference.
- Session shell is loaded only through Session-view actions: `V2Workbench` calls `onEnsureActivityLoaded` only when `activeView === "session"`.
- Deep data is selected-resource driven:
  - selected file diff loads from `ReviewWorkspace` when an active file exists;
  - selected Turn detail loads only when a non-`all` Turn is restored or selected;
  - scoped Insight loads from `V2Workbench` for the active Session/Turn/File scope.
- Background preload is bounded:
  - user-triggered Turn/file/Insight loads call direct request methods;
  - background preload queue is capped at 2 concurrent jobs;
  - duplicate preload jobs are deduped by stable resource key;
  - `localStorage.adw.session.preloadDisabled = "true"` disables background preloading.
- Stable key/selector tests cover:
  - Turn detail cache keys;
  - file diff cache keys;
  - Insight scope cache keys;
  - next Turn preload selection ignoring the synthetic `all` scope.

## Validation Run

- `npm run lint` passed.
- `npm run build` passed.
- `npm run test:review-session` passed.
- `npm run test:session-perf` passed with generated large data:
  - 100 Session summaries.
  - 100 Turns in the selected Session.
  - 500 changed files.
  - long prompt, transcript excerpts, command output summaries, and a 200-line selected diff fixture.
  - measured results on 2026-06-18:
    - `buildLiveV2Data large session`: 14.08ms
    - `scoped diff lookup`: 0.05ms
    - `progressive cache key generation`: 0.69ms for 1500 keys
    - `next preload turn selection`: 0.07ms
- `cargo check` passed after the progressive loading changes.
- `npm run smoke:session` passed:
  - uses `scripts/session-ui-smoke.mjs`;
  - starts the built app on port 1421;
  - drives Chrome through CDP on port 9223;
  - rapidly clicks Session cards, a Turn, and file tabs;
  - asserts top navigation, Session list, Turn timeline, Diff viewer, AI Insight, collapsed Prompt, resize separators, and non-trivial visible text remain present;
  - writes `research/session-ui-smoke-cdp.png`;
  - closes 1421 and 9223 after the run.
- `ADW_PREVIEW_PORT=1421 npm run dev` served the built app without using 1420.
- Chrome headless DOM smoke for `http://127.0.0.1:1421/?view=session` passed:
  - Session navigation was active.
  - Session list, Session header, Turn timeline, file list, Diff viewer, and AI Insight rendered.
  - Prompt was collapsed by default.
  - Tauri runtime unavailable warnings stayed local to affected panels in browser preview.
- Smoke screenshot copied to `research/session-smoke.png`.
- Follow-up port checks confirmed both 1420 and 1421 were closed after the smoke.

## Pending Manual Measurements

Manual exploratory large-session interaction timing remains optional. The preview script now supports `ADW_PREVIEW_PORT`, so future smoke should use a non-1420 port unless the user explicitly permits 1420.

Record these UI-level values when a safe preview port or desktop runtime is available:

- Overview first usable render time.
- Session shell first usable render time.
- Selected Turn detail load time.
- Selected file diff load time.
- Memory snapshot after opening a 100-Turn / 500-file Session.
- Obvious UI jank during rapid Session, Turn, and file switching.

## Expected Pass Criteria

- Overview must render from fast summaries without waiting for shell or deep requests.
- Session must render shell metadata and file/Turn lists without full prompt, AI Insight, or full diff payloads.
- Deep failures should remain localized to Turn, file diff, or Insight panels.
- Rapid switching should not show mismatched Session/Turn/file data because shell, Turn, diff, and Insight responses are keyed and stale-guarded.
