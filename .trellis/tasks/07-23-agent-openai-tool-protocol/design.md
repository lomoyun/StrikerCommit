# OpenAI-Compatible Tool Protocol — Design

## Boundary

`chat::openai` compiles provider-neutral inputs and normalizes provider output. It must not import repository/session services or invoke `ToolRegistry`.

## Request Compilation

Map:

- instruction blocks -> system/developer-compatible content supported by the target API
- context blocks -> deterministic labeled context content
- user/assistant text -> corresponding chat messages
- assistant `ContentBlock::ToolCall` -> assistant tool-call entries
- tool `ContentBlock::ToolResult` -> tool messages with matching call IDs
- `ToolDefinition` -> function tool with name, description, and parsed JSON Schema

Only send a tools array when tools are available and provider capabilities permit it. Use automatic tool choice unless Runtime/config explicitly disables tools.

## Stream Normalization

Maintain per-response builders keyed primarily by provider tool-call index and stabilized by ID when emitted. Normalize chunks into:

```text
ToolCallStart { id, name }
ToolCallDelta { id, arguments_delta }
ToolCallDone { id, name, arguments_json }
```

Text, usage, errors, cancellation, and completion continue to map to their existing `ModelEvent` variants. Completion must flush all valid pending builders exactly once.

## Validation and Errors

- Parse tool schemas before request submission.
- Reject unsupported content roles/blocks at the adapter boundary.
- Treat malformed provider chunks as recoverable provider failures with stable codes/messages.
- Never panic on missing ID/name in an intermediate delta; retain partial builder state until completion or fail explicitly.

## Compatibility

Text-only OpenAI-compatible requests must retain model/env selection and visible streaming behavior. Provider wire structs stay private to the adapter.

## Rollback

Tool support is capability-gated. If production tool parsing is unstable, disable passing tool definitions while retaining the new text stream contract.
