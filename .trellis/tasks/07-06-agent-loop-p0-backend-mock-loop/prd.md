# P0: Agent Loop backend mock loop

## Goal

Implement the first backend-only Agent Loop slice for ADW: a deterministic, testable loop engine that can run model-only and model-tool-model flows using mock provider events and fake tools.

This P0 does not connect real OpenAI tool calling, real ADW tools, UI tool visualization, or DB event persistence. Its purpose is to lock down the control-flow contract, stop conditions, safety boundaries, and internal IR flow before integrating providers and tools.

## Requirements

* Add a loop control module under `src-tauri/src/chat/`, preferably `loop_service.rs`.
* Add provider-neutral loop/event types needed by the loop:
  * `AgentLoopInput`
  * `AgentLoopState`
  * `AgentLoopStatus`
  * `LoopConfig`
  * `LoopStopReason`
  * `ModelEvent`
  * `ModelStepOutput`
  * `ToolCall`
  * `ToolDefinition`
  * `ToolExecutionResult`
* Add a small tool registry abstraction for P0, preferably in `tools.rs`.
* Support model-only flow:
  * append user message
  * request mock model
  * return final assistant answer when no tool calls are present
* Support model-tool-model flow:
  * collect model tool calls
  * validate against registry
  * execute read-only fake tools
  * append `ContentBlock::ToolCall`
  * append `ContentBlock::ToolResult`
  * request the mock model again
  * return final answer
* Enforce stop conditions:
  * cancellation
  * `max_steps`
  * `max_tool_calls_per_step`
  * `max_total_tool_calls`
  * unsupported tool
  * invalid tool arguments
  * confirmation required
  * provider error
  * tool error
* Keep existing `service::run_chat` behavior unchanged.
* Keep current IPC `ChatStreamEvent` unchanged for P0.
* Do not add real ADW tools, shell tools, write tools, DB migrations, or frontend changes in P0.

## Acceptance Criteria

* [x] A model-only loop returns `finalAnswer` and equivalent assistant text without executing tools.
* [x] A mock model can request one read-only fake tool, receive a tool result, and then return a final answer.
* [x] Tool calls and tool results are appended through `ContentBlock::ToolCall` and `ContentBlock::ToolResult`.
* [x] `max_steps` stops runaway model-tool loops with `LoopStopReason::MaxStepsReached`.
* [x] `max_tool_calls_per_step` and `max_total_tool_calls` stop excessive tool use with structured reasons.
* [x] Unknown tool names do not panic and return `UnsupportedTool` or an equivalent structured stop.
* [x] Invalid tool JSON/schema does not panic and becomes a tool error or structured stop.
* [x] `requiresConfirmation` tools are not executed and stop with `ConfirmationRequired`.
* [x] Cancellation before/during a model step returns `Canceled`.
* [x] Provider errors and tool errors are distinguishable in loop output.
* [x] Existing chat model/provider/service tests still pass.
* [x] P0 tests use mock provider/fake registry only and require no network credentials.

## Definition of Done

* New loop/types/tool registry code is covered by focused Rust unit tests.
* Existing `cargo test` for `src-tauri` passes.
* `rustfmt` passes for touched Rust files.
* Documentation/spec references remain consistent with `docs/agent-loop-design.md`.
* No frontend IPC, TypeScript contract, SQLite schema, or real provider behavior is changed by this task.

## Technical Approach

### Layering

P0 should preserve the current model/provider split:

```text
AgentLoopInput
  -> loop_service::run_agent_loop
  -> AgentRequest
  -> MockLoopModel / internal model-step abstraction
  -> ModelEvent / ModelStepOutput
  -> ToolRegistry
  -> ToolExecutionResult
  -> AgentRequest
  -> Final / Stopped / Error
```

The loop layer owns control flow. Provider adapters only normalize model events. Tool registry only validates/executes known tools.

### Suggested files

* `src-tauri/src/chat/loop_service.rs`
* `src-tauri/src/chat/tools.rs`
* `src-tauri/src/chat/loop_tests.rs`
* optional `src-tauri/src/chat/model_event.rs` if `ModelEvent` would make `loop_service.rs` too large

### Type sketch

```text
AgentLoopInput
  user_message: String
  instructions: Vec<InstructionBlock>
  context: Vec<ContextBlock>
  conversation: Vec<AgentMessage>
  config: LoopConfig

LoopConfig
  max_steps: u32
  max_tool_calls_per_step: u32
  max_total_tool_calls: u32
  timeout_ms?: u64
  allow_destructive_tools: bool
  stop_on_tool_error: bool

AgentLoopOutput
  stop_reason: LoopStopReason
  final_text: String
  state: AgentLoopState
```

Implementation may adjust names to fit Rust conventions, but the semantic fields should remain equivalent.

### Default config

* `max_steps = 8`
* `max_tool_calls_per_step = 8`
* `max_total_tool_calls = 32`
* `allow_destructive_tools = false`
* `stop_on_tool_error = false`

### P0 test strategy

Use deterministic mocks:

* `MockLoopModel` returns scripted `ModelEvent` / `ModelStepOutput` sequences.
* `FakeToolRegistry` records calls and returns scripted tool results.
* Tests assert final stop reason, final text, step count, tool count, and conversation content blocks.

Do not depend on real OpenAI, Anthropic, Gemini, git, filesystem diff, database, or UI.

## Out of Scope

* OpenAI-compatible tool-call streaming parser.
* Anthropic/Gemini native adapters.
* Real ADW read-only tools.
* Write/destructive tools.
* Shell command execution.
* Git commit/checkout/switch tools.
* UI tool-call display.
* IPC event expansion.
* SQLite `chat_events` or equivalent persistence.
* Provider configuration UI.

## Technical Notes

* Main design doc: `docs/agent-loop-design.md`.
* Model-layer design doc: `docs/agent-provider-neutral-message-model.md`.
* Backend spec: `.trellis/spec/backend/chat-harness.md`.
* Existing internal IR: `src-tauri/src/chat/model.rs`.
* Existing provider abstraction: `src-tauri/src/chat/provider.rs`.
* Existing single-turn service: `src-tauri/src/chat/service.rs`.

## Decision (ADR-lite)

**Context**: Agent Loop introduces multi-step model execution and tool calls. Implementing real providers, real tools, UI events, and persistence at the same time would obscure the core risks: loop state, stop conditions, and tool safety.

**Decision**: P0 is backend-only and mock-driven. It implements the loop engine, loop contracts, fake tool registry, and tests, while preserving current chat behavior.

**Consequences**:

* The core loop can be tested without network, credentials, UI, or database migrations.
* Provider-specific tool-call parsing is deferred to the next slice.
* Real ADW tool integration waits until safety and stop behavior are proven.
