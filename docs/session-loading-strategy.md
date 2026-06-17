# Session Loading Strategy

## Product Description

ADW now loads review sessions progressively so large Codex or manual sessions stay usable.

- Activity list loads lightweight session summaries only.
- Opening a session loads metadata, snapshots, review files, and lightweight turn cards.
- Opening a specific turn loads that turn's full detail on demand, including persisted diff snapshots.
- Large diff data is no longer part of the default session-detail path.

## How Users Use It

1. Open a project.
2. Select an Activity from the left panel.
3. Review the turn timeline immediately from lightweight turn cards.
4. Click a turn when you need its scoped files or detailed diff context.
5. Click files in the scope to inspect the live diff as usual.

## Implementation Notes

- `list_review_sessions` uses SQL-level repository filtering and precomputed counts.
- `get_review_session` returns lightweight turns without embedded diff snapshots.
- `get_review_session_turn` loads the full persisted turn only when the UI asks for it.
- Existing sessions are migrated by backfilling summary counts and per-turn rows from the legacy `turns_json` column.
- Re-importing the same Codex session is supported: turn rows are keyed by `(review_session_id, id)` so repeated external turn ids do not break local loading.

## Loading Time Test

Run this command to record session loading timings:

```bash
cargo test session_loading_records_timing_metrics -- --nocapture
```

The test seeds a synthetic workload with multiple sessions, turns, and files, then records:

- `listMs`: Activity list summary loading time.
- `detailMs`: selected session lightweight detail loading time.
- `turnDetailMs`: full selected turn loading time.

The latest result is written to `src-tauri/target/session-loading-metrics.json`.
