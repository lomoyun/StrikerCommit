# Unified Agent Runtime Entry — Parent Implementation Plan

## Execution Order

1. Finish planning and review all child artifacts.
2. Implement and archive `07-23-agent-runtime-unification`.
3. Implement and archive `07-23-agent-openai-tool-protocol`.
4. Implement and archive `07-23-agent-readonly-adw-tools`.
5. Implement `07-23-agent-runtime-integration` after the preceding contracts are stable.
6. Run parent-level cross-child acceptance review.
7. Update backend/shared specs with the final Runtime/provider/tool boundary.

The task tree does not encode dependencies automatically; the ordering above is authoritative.

## Parent Review Gates

- Gate A: streamed Runtime can run Mock text-only chat with current events.
- Gate B: OpenAI adapter compiles/parses tool protocol without executing tools.
- Gate C: all five tools pass scope, schema, budget, and error tests independently.
- Gate D: `start_chat` uses the Runtime and full regression suite passes.

## Validation

```bash
cd src-tauri && cargo fmt --check
cd src-tauri && cargo clippy --all-targets --all-features -- -D warnings
cd src-tauri && cargo test chat::
cd src-tauri && cargo test
npm run type-check
```

Use the actual repository package scripts if the final frontend type-check command differs.

## Rollback Points

- Before command routing changes: retain old `run_chat` as a thin wrapper.
- Before OpenAI tools are enabled: capability-gate tool definitions.
- Before frontend optional context is sent: context-less text chat remains valid.
- Before duplicate path removal: require Mock, cancellation, persistence, and OpenAI compile tests to pass.

## Planning Completion

Do not start the parent as an implementation task. Review and start the first child that owns executable work.
