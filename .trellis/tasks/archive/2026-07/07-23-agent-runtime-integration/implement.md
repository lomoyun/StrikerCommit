# Agent Runtime Integration Acceptance — Implementation Plan

## Preconditions

- Runtime-unification child is implemented, checked, and archived.
- OpenAI-tool-protocol child is implemented, checked, and archived.
- Read-only-tools child is implemented, checked, and archived.

## Steps

1. Extend Rust/TypeScript `ChatRequest` with optional Agent context and add serialization compatibility tests.
2. Pass selected repository/review/turn context through the existing frontend chat hook/API without adding tool visualization.
3. Build validated `ToolScope` and scoped registry at the command/application boundary.
4. Replace `start_chat` internal routing with the unified Runtime while preserving spawn/channel/cancel cleanup.
5. Adapt Runtime outcomes to existing event and persistence policies.
6. Add command/service integration tests for text-only Mock, no-context fallback, tool-enabled flow, cancellation, error, and persistence.
7. Run cross-layer contract/type checks.
8. Remove obsolete duplicate traits/functions or make the remaining wrapper explicitly delegate to Runtime.
9. Run full backend and frontend quality gates.

## Validation

```bash
cd src-tauri && cargo fmt --check
cd src-tauri && cargo test chat::
cd src-tauri && cargo test
cd src-tauri && cargo clippy --all-targets --all-features -- -D warnings
npm run type-check
```

Confirm the actual frontend script in `package.json` before execution.

## Review Gates

- Existing callers require no payload migration.
- Rust and TypeScript event unions remain unchanged and synchronized.
- Exactly one terminal event is observed in every tested stop path.
- Persistence tests prove Error never stores a partial assistant turn.
- No obsolete independent orchestration path remains.

## Rollback Points

- Revert only command routing while retaining completed Runtime/provider/tool contracts.
- Disable scoped registry construction to restore text-only Runtime behavior.
- Do not delete legacy wrappers until all integration regressions pass.
