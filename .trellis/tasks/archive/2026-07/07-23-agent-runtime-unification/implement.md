# Unify Async Agent Runtime — Implementation Plan

1. Inventory current `LlmStreamer`, `LoopModel`, `ModelEvent`, loop-state, sink, cancellation, and test seams.
2. Define the streamed provider step contract and migrate Mock provider first.
3. Refactor model-event assembly so fragmented tool calls produce one deterministic step output.
4. Convert `run_agent_loop` into an async Runtime that consumes event streams.
5. Add a sink/projection boundary for text deltas and terminal compatibility events.
6. Implement usage aggregation, timeout, cancellation, limits, and single-terminal guarantees.
7. Adapt or replace existing loop test support with streamed fake providers.
8. Make any retained `run_chat` function a thin Runtime wrapper.
9. Run focused and backend tests.

## Validation

```bash
cd src-tauri && cargo fmt --check
cd src-tauri && cargo test chat::loop_tests
cd src-tauri && cargo test chat::service_tests
cd src-tauri && cargo test chat::model_tests
cd src-tauri && cargo clippy --all-targets --all-features -- -D warnings
```

## Review Gates

- Mock compatibility is green before changing production command routing.
- Every stop reason has a test.
- No provider adapter invokes tools.
- No second orchestration implementation remains undocumented.

## Rollback Point

Do not delete the old production wrapper until the integration child has switched `start_chat` and passed persistence/cancellation tests.
