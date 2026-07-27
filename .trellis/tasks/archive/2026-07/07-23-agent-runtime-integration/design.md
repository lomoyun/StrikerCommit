# Agent Runtime Integration Acceptance — Design

## Production Flow

```text
frontend startChat
  -> Tauri start_chat
       -> generation/cancel registration
       -> persistence/session preparation
       -> convert ChatRequest + trusted app context to AgentRunInput/ToolScope
       -> select ModelProvider
       -> build scoped ToolRegistry
       -> run unified Agent Runtime
       -> project Runtime events/outcome to ChatStreamEvent
       -> persist eligible visible text
       -> cleanup cancellation registry
```

## IPC Compatibility

Keep command names and current arguments. Add an optional request field conceptually equivalent to:

```text
agentContext?: {
  repositoryPath?: string
  reviewSessionId?: string
  turnId?: string
}
```

Rust naming/serde and TypeScript naming must remain synchronized. Old requests deserialize successfully with no context. Repository/session values are validated by the backend and are not treated as model-controlled tool arguments.

## Event Projection

- Forward model-visible text as `delta`.
- Aggregate all step usage and emit one `usage` near completion.
- Emit one `done`, `canceled`, or `error` for the whole Runtime.
- Do not expose internal ToolCall/ToolResult/step events in this delivery.
- Persist the assistant text actually emitted so UI and storage agree.

## Error Mapping

Create stable compatibility mappings for ProviderError, Timeout, MaxSteps, MaxToolCalls, UnsupportedTool, ToolError, ConfirmationRequired, and invalid input/scope. The existing event shape remains unchanged; code/message distinguish outcomes.

## Migration

First route Mock text chat through the Runtime and prove exact regressions. Then enable scoped tools and OpenAI tool definitions. Finally remove obsolete paths and dead-code allowances that are no longer justified.

## Rollback

Keep command signatures stable. Until the final cleanup commit, routing can return to the delegating text-only wrapper if production integration fails. Tool registration can be disabled independently by returning an empty scoped registry.
