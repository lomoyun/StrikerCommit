# Unify Async Agent Runtime — Design

## Current Problem

`service::run_chat` consumes `ChatStreamEvent` directly from `LlmStreamer`, while `run_agent_loop` calls a synchronous `LoopModel` returning a complete `ModelStepOutput`. Production streaming and loop control therefore cannot share an execution path.

## Target Contracts

Introduce one provider-facing stream contract:

```rust
pub trait ModelProvider: Send + Sync {
    fn capabilities(&self) -> ProviderCapabilities;
    fn stream_step(
        &self,
        request: AgentRequest,
        tools: Vec<ToolDefinition>,
        cancel: CancellationToken,
    ) -> Result<BoxStream<'static, ModelEvent>, LlmError>;
}
```

The concrete type/name may follow project conventions, but there must be only one semantic provider boundary.

Runtime input combines the existing loop input, a provider, a scoped registry, cancellation, and an output sink. The Runtime owns state transitions and stop reasons; the command layer owns Tauri channel lifetime and persistence setup.

## Event Flow

For each model step:

1. Build `AgentRequest` from current state.
2. Pass capability-compatible tool definitions to the provider.
3. Consume `ModelEvent` incrementally.
4. Forward visible text deltas through the compatibility sink.
5. Accumulate step text, usage, and tool-call fragments.
6. On final text-only step, finish.
7. On tool calls, append assistant `ToolCall` blocks, execute serially, append `ToolResult` blocks, and repeat.

Runtime accumulates usage and sends the compatibility `usage` event once before final `done`.

## Error and Terminal Mapping

- provider cancellation -> `Canceled`
- user cancellation -> `Canceled`
- timeout -> explicit Timeout stop reason
- provider failure -> ProviderError
- invalid/unknown tool -> structured tool/unsupported stop or model-visible error according to policy
- confirmation/destructive tool -> ConfirmationRequired, never execute
- successful final answer -> FinalAnswer

Only the compatibility layer maps these outcomes to current frontend `error`/`canceled`/`done` events.

## Compatibility Strategy

Keep the old `run_chat` signature temporarily as a wrapper if needed by tests. It must delegate to the Runtime rather than remain independent. Remove the old trait/path after command integration proves compatibility.

## Rollback

Land the new Runtime beside the current command route. If regressions occur, command routing can remain on the old wrapper while the async Runtime tests stay isolated.
