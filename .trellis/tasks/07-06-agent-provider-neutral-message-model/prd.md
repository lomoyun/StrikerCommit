# Agent Provider-Neutral Message Model

## Goal

Build a provider-neutral internal message model for the Agent chat harness so ADW can keep one semantic conversation/context representation while compiling it into provider-specific wire protocols such as OpenAI-compatible chat, Anthropic Messages, and Gemini GenerateContent.

This task is a model-layer refactor. It should preserve the current user-visible Agent chat behavior while moving provider-specific request shaping out of generic chat flow and into adapter boundaries.

## Requirements

* Add a backend-internal IR for Agent requests. The first version covers text messages plus ADW context/instructions.
* Keep the frontend IPC contract lightweight. The existing `ChatRequest` from the UI can remain the external input shape for this task.
* Represent context as first-class semantics instead of flattening everything into ordinary user messages.
* Use layered context injection:
  * stable rules and behavioral constraints become instruction blocks
  * ADW facts and evidence become context blocks
* Introduce provider adapter boundaries so providers compile from the internal IR into their own protocol shapes.
* Migrate the existing OpenAI-compatible provider to compile from the new IR.
* Preserve the local-first fallback: if `ADW_LLM_API_KEY` is unset, chat still uses `MockStreamer`.
* Keep current streaming event contract unchanged: `delta`, `usage`, `done`, `error`, `canceled`.
* Add tests for conversion/compile behavior and ensure existing chat streaming/cancel/persistence tests continue to pass.

## Acceptance Criteria

* [x] Internal IR types exist for agent request, instructions, context, messages, content blocks, generation config, provider capabilities.
* [x] `ChatRequest` can be converted into an internal `AgentRequest` without changing frontend IPC.
* [x] OpenAI-compatible request compilation goes through the internal IR rather than directly using `ChatRequest`.
* [x] Instruction blocks and evidence context blocks are kept distinct in tests.
* [x] Unsupported role/content conversions return recoverable provider errors.
* [x] Existing mock stream behavior is unchanged.
* [x] Existing OpenAI-compatible env selection remains unchanged.
* [x] Targeted Rust tests pass for chat model/provider/service/storage behavior.

## Definition of Done

* Rust tests added or updated for the model conversion and OpenAI-compatible compile path.
* Existing chat tests still pass.
* No frontend UI behavior changes are introduced by this task.
* No Anthropic/Gemini network calls are added in this task.
* Any new architecture convention is captured in code comments and, if useful, project specs.

## Technical Approach

Add a `chat::model` module as the internal IR layer:

* `AgentRequest`: internal provider-neutral request.
* `InstructionBlock`: stable instructions/rules.
* `ContextBlock`: ADW facts/evidence with source, title, text, priority, visibility.
* `AgentMessage`: role enum plus content blocks.
* `ContentBlock`: first version supports text and context; reserves room for future tool/image/file blocks.
* `GenerationConfig`: provider-neutral model/config fields currently needed by the harness.
* `ProviderCapabilities`: feature flags for adapter support.

Keep `chat::types::ChatRequest` as the IPC-facing input. Convert it to `AgentRequest` near the provider boundary. Migrate `OpenAiStreamer` so it builds an OpenAI-compatible request from `AgentRequest`.

The first implementation should define adapter seams for Anthropic/Gemini by keeping IR semantics provider-neutral, but it should not implement real Anthropic/Gemini HTTP clients.

## Follow-up Design: Agent Loop

Agent Loop is the next control-flow layer after the provider-neutral model. It is documented in `docs/agent-loop-design.md`.

### Goal

Support multi-step agent execution:

1. append user message to conversation,
2. request the model with instructions/context/history,
3. execute requested tools through a registry,
4. append tool results back into the internal IR,
5. repeat until final answer, cancel, stop limit, provider error, or tool error.

### Requirements Draft

* Agent Loop must live outside provider adapters. OpenAI/Anthropic/Gemini adapters only compile provider requests and normalize provider stream events.
* Loop state must be explicit: conversation, instructions, context, step index, total tool call count, status.
* Stop conditions must be configurable: max steps, max tool calls per step, max total tool calls, timeout, cancellation, confirmation-required.
* Tool execution must go through a `ToolRegistry`; models cannot execute arbitrary commands.
* First tool scope should be read-only ADW tools such as repository status, review session, turn detail, file diff, and context pack.
* Write/destructive tools are out of scope for the first loop implementation; future write actions must become user-confirmed proposals.
* Tool calls/results should use `ContentBlock::ToolCall` and `ContentBlock::ToolResult`, preserving the provider-neutral IR.
* UI event expansion should be considered separately from backend loop correctness. The backend can first validate loop behavior with mock provider/tools.
* Loop input should describe user intent and selected ADW context, not provider prompt text. Backend context assembly owns `ContextBlock` construction.
* Loop output must include a structured stop reason: final answer, canceled, max steps, max tool calls, timeout, provider error, tool error, unsupported tool, or confirmation required.
* Model stream parsing should normalize provider output into an internal `ModelEvent` type before loop logic consumes it.
* Tool definitions must include schema, safety level, timeout/output budget, and stable snake_case names.
* Tool results should include bounded text for the model plus optional structured JSON for UI/debugging.
* First implementation should keep tool execution serial for deterministic state and testability.

### Agent Loop MVP Scope

P0 backend loop:

* Add loop types: `AgentLoopInput`, `AgentLoopState`, `LoopConfig`, `LoopStopReason`, `ModelEvent`, `ToolCall`, `ToolDefinition`, `ToolExecutionResult`.
* Add `loop_service::run_agent_loop` that can complete model-only and model-tool-model flows with mock provider/tools.
* Enforce max steps, max per-step tool calls, max total tool calls, cancellation, unknown-tool handling, and confirmation-required handling. Keep timeout as a reserved config/stop-reason field until asynchronous provider/tool integration can enforce it.
* Append tool calls/results through `ContentBlock::ToolCall` / `ContentBlock::ToolResult`.
* Keep existing `service::run_chat` behavior unchanged for normal chat.

P1 provider/tool integration:

* Extend OpenAI-compatible adapter to compile tool definitions and parse tool-call stream into `ModelEvent`.
* Register read-only ADW tools for repository status, file diff, review session, turn detail, and context pack.
* Add output budgets and schema validation to every registered tool.

P2 UI/history:

* Extend IPC events when the frontend is ready to display tool calls/results.
* Add persistent loop events only after backend loop behavior is stable.

### Agent Loop Acceptance Criteria Draft

* [x] A model-only loop returns the same user-visible result shape as current single-turn chat.
* [x] A loop can execute one read-only tool, append its result, and continue to a final model answer.
* [x] Tool calls/results are preserved in the internal IR and never flattened before provider adapter compilation.
* [x] Unknown tools and invalid arguments return structured errors without panics.
* [x] Read-only tool failures can be returned as tool results; configured hard failures stop the loop with `toolError`.
* [x] `max_steps`, `max_tool_calls_per_step`, and `max_total_tool_calls` stop runaway loops with explicit reasons.
* [x] Cancellation stops provider streaming and prevents not-yet-started tool calls.
* [x] `requiresConfirmation` and destructive tools are not auto-executed.
* [x] Provider adapters do not call ADW tools directly.
* [x] The first loop implementation is covered by mock provider/tool unit tests.

### Agent Loop Default Decisions

**Context**: The loop introduces execution control, tool safety, stop conditions, and future UI/history expansion. These decisions need stable defaults before code implementation.

**Decision**:

* Backend loop correctness comes before UI visualization.
* Tool execution is serial in the first version.
* First auto-executable tools are read-only only.
* Tool errors are model-visible results by default unless the config says to stop.
* Persistence of detailed loop events is deferred until after backend loop behavior is verified.

**Consequences**:

* The first implementation can be tested without network, UI, or DB migration.
* UI will initially see only text/final status unless a later slice extends IPC events.
* Safety policy remains centralized in `ToolRegistry` and `loop_service`, not provider adapters.

### Suggested Implementation Slices

* PR1: loop types, `loop_service.rs`, mock provider/tool loop tests.
* PR2: provider-neutral tool-call events and OpenAI-compatible tool-call parsing.
* PR3: read-only ADW tool registry.
* PR4: frontend loop/tool event display.
* PR5: persisted loop events/history replay.

## Decision (ADR-lite)

**Context**: The current `Message { role, content: String }` shape is too close to OpenAI chat and too thin for ADW context, provider-specific system handling, tool results, or future multimodal content.

**Decision**: Use a backend-internal semantic IR and compile it into provider-specific wire shapes in adapters. First version covers text plus ADW context only.

**Consequences**:

* OpenAI-compatible behavior remains available while the provider boundary becomes cleaner.
* Anthropic/Gemini can be added later without leaking their wire shapes into UI or chat service code.
* Tool calling and multimodal support remain out of scope but have explicit type extension points.

## Out of Scope

* Anthropic native network adapter.
* Gemini native network adapter.
* Tool calling/action loops.
* Image/file/audio content support.
* Provider configuration UI.
* Frontend chat history/resume UI.
* Changing SQLite chat schema.

## Technical Notes

* Current IPC contract: `src-tauri/src/chat/types.rs`, mirrored in `src/types/contracts.ts`.
* Current OpenAI-compatible provider: `src-tauri/src/chat/openai.rs`.
* Current provider trait and mock fallback: `src-tauri/src/chat/provider.rs`.
* Current streaming service: `src-tauri/src/chat/service.rs`.
* Current frontend UI should remain unchanged: `src/features/agent/useChat.ts`, `src/features/agent/AgentView.tsx`.
* Provider protocol references considered during planning:
  * OpenAI Responses / chat-style message inputs
  * Anthropic Messages API with top-level/system-specific handling
  * Gemini GenerateContent with contents/parts and systemInstruction
