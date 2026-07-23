# Unified Agent Runtime Entry

## Goal

Make the provider-neutral Agent Runtime the single backend execution path for ordinary chat and multi-step tool use while preserving the existing frontend chat experience.

## Background

The backend currently has two separate paths:

- production chat: `start_chat -> service::run_chat -> LlmStreamer`
- tested Agent Loop core: `run_agent_loop -> LoopModel -> ToolRegistry`

The provider-neutral request model and the P0 mock loop already exist, but `start_chat` does not use the loop and the OpenAI-compatible provider does not yet support tool calls.

## Confirmed Decisions

- Preserve the `start_chat` and `cancel_chat` IPC commands during migration.
- Preserve the existing `delta`, `usage`, `done`, `error`, and `canceled` frontend event contract.
- Keep tool-step details internal during this delivery; do not add frontend tool visualization.
- Deliver a complete backend OpenAI-compatible model-tool-model loop, not only an architectural seam.
- Register five read-only ADW tools: repository status, file diff, review session, turn detail, and context pack.
- Use a parent task with independently verifiable child tasks.
- Keep tool execution serial in the first production runtime.

## Deliverables and Child Tasks

1. `07-23-agent-runtime-unification` — asynchronous model event runtime, single orchestration path, compatibility projection.
2. `07-23-agent-openai-tool-protocol` — OpenAI-compatible tool definition/message compilation and streamed tool-call parsing.
3. `07-23-agent-readonly-adw-tools` — scoped implementations of the five read-only ADW tools.
4. `07-23-agent-runtime-integration` — migrate `start_chat`, pass optional ADW scope, verify persistence/cancel/fallback, and remove duplicate paths.

The parent owns cross-child requirements and final integration review. It is not the normal implementation target.

## Requirements

- All production Agent requests must ultimately run through one provider-neutral Runtime.
- No-tool chat must be represented as the one-step degenerate case of the same Runtime.
- Provider adapters may compile requests and normalize response events, but may not execute ADW tools or control the loop.
- Tool execution must go through a scoped registry and must never permit arbitrary repository paths, shell execution, writes, or destructive actions.
- The OpenAI-compatible provider must support text, tool definitions, assistant tool calls, tool results, multiple streamed tool calls, cancellation, and usage aggregation.
- Missing `ADW_LLM_API_KEY` must retain deterministic local-first Mock behavior.
- Existing successful/canceled persistence behavior must remain compatible; provider or loop errors must not persist dangling assistant turns.
- Frontend request changes must be backward-compatible and limited to optional Agent context needed to establish trusted tool scope.
- Intermediate tool calls/results remain backend state in this delivery and are not added to persisted chat history.
- Anthropic and Gemini network adapters remain future work.

## Cross-Child Acceptance Criteria

- [ ] `start_chat` reaches the unified Agent Runtime for both Mock and OpenAI-compatible providers.
- [ ] A text-only request completes through one model step and emits the existing event sequence.
- [ ] An OpenAI-compatible request can complete `user -> tool call -> tool result -> final answer`.
- [ ] The five read-only ADW tools are available only when the request establishes a valid trusted scope.
- [ ] Repository/file/session/turn scope violations return structured recoverable errors without panics.
- [ ] Loop limits, timeout, cancellation, confirmation-required, unknown-tool, provider-error, and tool-error outcomes are deterministic.
- [ ] The frontend continues to handle only `delta`, `usage`, `done`, `error`, and `canceled`.
- [ ] Mock fallback output and cancellation behavior remain covered by regression tests.
- [ ] Chat persistence remains compatible for Done, Canceled, and Error outcomes.
- [ ] Duplicate production orchestration paths are removed or reduced to documented thin compatibility wrappers.
- [ ] Backend tests, frontend type-check, formatting, lint, and cross-layer checks pass.

## Out of Scope

- Anthropic or Gemini HTTP adapters.
- Tool-call visualization in the frontend.
- Persisted tool event/history schema.
- Shell command, file write, commit, or destructive tools.
- Parallel tool execution.
- Image/file/audio execution support.
