# Agent Runtime Integration Acceptance

## Goal

Migrate the production Tauri chat command to the unified Agent Runtime, add only the optional trusted ADW context needed by read-only tools, preserve frontend event/persistence behavior, and remove obsolete duplicate orchestration after full integration verification.

## Requirements

- Keep the public `start_chat(req, on_event)` and `cancel_chat(generation_id)` commands.
- Route Mock and OpenAI-compatible requests through the unified Runtime.
- Extend `ChatRequest` backward-compatibly with optional Agent context containing selected repository/session/turn identifiers.
- Mirror optional request context in TypeScript and pass the currently selected ADW context without adding new visible controls unless required.
- Build the trusted tool scope at the Tauri/application boundary and register only tools valid for that scope.
- Keep frontend events limited to `delta`, `usage`, `done`, `error`, and `canceled`.
- Emit exactly one terminal event per run and aggregate usage across steps.
- Preserve generation ID cancellation, spawned task/channel lifetime, registry cleanup, and local-first Mock fallback.
- Preserve persistence semantics: completed text and non-empty canceled partial text persist; errors do not.
- Keep intermediate tool calls/results in backend Runtime state and out of the existing chat persistence schema.
- Map Runtime stop reasons to stable compatibility error codes/messages.
- Remove or reduce old `run_chat`, `LlmStreamer`, and synchronous loop seams only after integration tests pass.

## Acceptance Criteria

- [x] `start_chat` uses the unified Runtime for text-only and tool-enabled requests.
- [x] Existing frontend callers without Agent context continue to work.
- [x] Selected repository/session/turn context creates a trusted scoped registry.
- [x] No-context chat remains text-only and preserves Mock fallback behavior.
- [x] OpenAI-compatible model-tool-model flow reaches a final answer through the command/service path.
- [x] Frontend event TypeScript/Rust contracts remain synchronized and tool events are not exposed.
- [x] Cancellation prevents subsequent tools and emits one `canceled` event.
- [x] Done/Canceled/Error persistence behavior matches existing tests.
- [x] Provider, loop limit, timeout, unsupported tool, confirmation-required, and tool failures emit deterministic compatibility errors.
- [x] Old duplicate production orchestration is removed or documented as a thin delegating wrapper.
- [x] Backend full tests, frontend type-check, formatting, lint, and cross-layer checks pass.

## Dependencies and Required Order

This task starts only after these child deliverables are implemented and checked:

1. `07-23-agent-runtime-unification`
2. `07-23-agent-openai-tool-protocol`
3. `07-23-agent-readonly-adw-tools`

The parent/child tree itself does not enforce this ordering.

## Out of Scope

- Frontend tool-call/result visualization.
- Persisted tool-event schema or history replay.
- Anthropic/Gemini adapters.
- Write/destructive tools.
