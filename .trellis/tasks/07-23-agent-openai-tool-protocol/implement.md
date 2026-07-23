# OpenAI-Compatible Tool Protocol — Implementation Plan

1. Inspect the `async-openai` version and exact request/stream types used by the repository.
2. Extend adapter compilation for tool definitions, assistant tool calls, and tool result messages.
3. Add explicit capability validation before request construction.
4. Introduce a bounded stream parser/builder for tool-call index, ID, name, and argument fragments.
5. Emit normalized model events and flush builders on provider completion.
6. Preserve cancellation, ordinary deltas, usage, error mapping, and environment selection.
7. Add table-driven compilation tests and synthetic streamed-response tests.
8. Run focused provider and chat tests.

## Validation

```bash
cd src-tauri && cargo fmt --check
cd src-tauri && cargo test chat::provider_tests
cd src-tauri && cargo test chat::model_tests
cd src-tauri && cargo test chat::
cd src-tauri && cargo clippy --all-targets --all-features -- -D warnings
```

## Review Gates

- Provider adapter contains no ADW tool execution.
- Multiple tool-call chunks are covered by deterministic tests.
- Tool-call IDs survive request/response round trips.
- Text-only regressions are green before enabling tools in integration.

## Rollback Point

Keep tool definitions capability-gated so production can temporarily run text-only without reverting the provider stream refactor.
