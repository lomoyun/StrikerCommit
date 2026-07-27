# Unified Agent Runtime Entry — Parent Design

## Target Architecture

```text
Tauri start_chat
  -> request/context conversion
  -> Agent Runtime
       -> ModelProvider::stream_step(AgentRequest, ToolDefinition[])
       -> ModelEvent stream
       -> scoped ToolRegistry
       -> append ToolCall/ToolResult to provider-neutral conversation
       -> repeat until stop
  -> compatibility event projection
  -> ChatStreamEvent channel + existing persistence policy
```

## Ownership Boundaries

- `chat::commands`: IPC, cancellation registry, task lifetime, trusted app/database context.
- `chat::service` / new runtime module: orchestration, event projection, aggregate outcome, persistence-facing result.
- `chat::model`: provider-neutral semantic request/history blocks.
- `chat::provider`: provider selection and provider capability contract.
- `chat::openai`: OpenAI-compatible compilation and stream normalization only.
- `chat::tools`: definitions, scope, validation, execution, budgets; no model calls.
- frontend: supplies optional selected ADW context and consumes the unchanged chat event union.

## Core Contracts

The provider boundary becomes a streamed step interface conceptually equivalent to:

```rust
trait ModelProvider: Send + Sync {
    fn capabilities(&self) -> ProviderCapabilities;
    fn stream_step(
        &self,
        request: AgentRequest,
        tools: Vec<ToolDefinition>,
        cancel: CancellationToken,
    ) -> Result<BoxStream<'static, ModelEvent>, LlmError>;
}
```

The Runtime consumes normalized `ModelEvent`s, accumulates each step, executes any calls serially through `ToolRegistry`, appends `ContentBlock::ToolCall` and `ContentBlock::ToolResult`, then requests the next step.

## Compatibility

- Keep `start_chat(req, on_event)` and `cancel_chat(generation_id)`.
- Extend `ChatRequest` only with an optional Agent-context object; old callers remain valid.
- Keep the current frontend event union. Tool events are not projected in this delivery.
- Emit exactly one terminal event for the whole Runtime.
- Aggregate usage across steps before the final `usage` event.
- Keep persistence based on the text actually emitted to the UI so stored and visible assistant content do not diverge.

## Trusted Tool Scope

A per-run scope is assembled by the command/application boundary, not by the model:

```text
ToolScope
- canonical repository path (optional)
- database path
- selected review session id (optional)
- selected turn id (optional)
```

Tools accept only operation-specific arguments. They do not accept an arbitrary repository root. Relative file paths are canonicalized and checked against the scoped repository. Session and turn ownership are validated before loading data.

## Rollout and Rollback

1. Introduce the streamed provider/runtime contracts while retaining the old chat wrapper.
2. Make Mock text chat pass through the Runtime and verify exact compatibility.
3. Add OpenAI tool protocol support behind provider capabilities.
4. Add scoped tools.
5. Switch `start_chat` to the Runtime and run integration checks.
6. Remove duplicate internals only after compatibility tests are green.

Each child must leave a testable boundary. If integration fails, restore command routing to the old wrapper without reverting provider-neutral models or isolated tool implementations.

## Key Trade-offs

- Existing UI compatibility is favored over exposing rich tool progress now.
- Serial tool execution is favored over throughput for deterministic safety and tests.
- A streamed provider boundary is required even though the first mock loop was synchronous; otherwise production cancellation and deltas cannot share the loop.
- Optional request context is accepted as a minimal cross-layer change because safe real tools need a trusted repository/session scope.
