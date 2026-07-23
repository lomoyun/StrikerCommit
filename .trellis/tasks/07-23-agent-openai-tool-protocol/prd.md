# OpenAI-Compatible Tool Protocol

## Goal

Extend the OpenAI-compatible provider adapter so the unified Runtime can send provider-neutral tool definitions/history and normalize streamed OpenAI tool calls into `ModelEvent` without leaking wire types into loop logic.

## Requirements

- Compile provider-neutral tool definitions into OpenAI-compatible function tools.
- Compile instructions, context, user/assistant text, assistant tool calls, and tool results into valid OpenAI-compatible messages.
- Preserve tool call IDs across assistant calls and tool-result messages.
- Parse streamed tool-call start/name/argument fragments and completion into normalized `ModelEvent`s.
- Support multiple tool calls in one model step, including interleaved chunks identified by index/id.
- Continue streaming ordinary text deltas and usage.
- Respect cancellation and terminate the provider stream promptly.
- Capability-gate tools and return recoverable errors when a provider/model does not support required content.
- Keep environment-based OpenAI-compatible selection unchanged.
- Do not execute tools inside the adapter.

## Acceptance Criteria

- [ ] Requests with tool definitions compile to valid OpenAI-compatible payloads.
- [ ] Assistant `ToolCall` and tool `ToolResult` blocks compile with matching IDs.
- [ ] Split JSON argument chunks assemble into one normalized tool call.
- [ ] Multiple/interleaved tool calls assemble deterministically.
- [ ] Text-only request behavior remains compatible.
- [ ] Empty text with valid tool calls is accepted as a model step.
- [ ] Malformed/unsupported content returns a structured recoverable error without panic.
- [ ] Cancellation and provider errors normalize into Runtime-consumable events.
- [ ] Unit tests cover request compilation and streamed chunk parsing.

## Dependencies

- Uses the streamed provider contract from `07-23-agent-runtime-unification`.
- Must be complete before production integration enables real OpenAI-compatible tool loops.

## Out of Scope

- Tool execution and ADW data access.
- Anthropic/Gemini adapters.
- Frontend tool events.
