# Unify Async Agent Runtime

## Goal

Replace the split production-chat and synchronous mock-loop orchestration with one asynchronous, provider-neutral Runtime that supports streamed model events, multi-step tool execution, cancellation, limits, and compatibility output.

## Requirements

- Define one streamed provider boundary accepting `AgentRequest`, available tool definitions, and cancellation.
- Normalize every provider response into `ModelEvent`; Runtime code must not parse provider wire formats.
- Make the Agent Loop asynchronous and consume model events incrementally.
- Preserve provider-neutral `ToolCall` and `ToolResult` blocks across steps.
- Execute tool calls serially through `ToolRegistry`.
- Enforce max steps, per-step/total tool limits, timeout, cancellation, confirmation-required, unknown-tool, provider-error, and configured tool-error behavior.
- Support text-only chat as a one-step execution of the same Runtime.
- Provide a compatibility sink that emits existing `ChatStreamEvent`s and one terminal event.
- Aggregate usage across model steps.
- Retain deterministic Mock behavior and no-key fallback semantics.
- Keep persistence policy outside provider adapters.

## Acceptance Criteria

- [x] A streamed `ModelProvider` replaces synchronous `LoopModel` as the Runtime boundary; legacy `LlmStreamer` remains only as a temporary production compatibility path until the integration child.
- [x] Mock text-only execution passes through the asynchronous Runtime.
- [x] A fake streamed provider can execute model-tool-model and return a final answer.
- [x] Tool calls/results remain structured in the internal conversation.
- [x] Cancellation stops event forwarding and prevents not-yet-started tool calls.
- [x] Timeout and all configured limits produce explicit stop reasons.
- [x] Usage is accumulated across steps.
- [x] Runtime emits no more than one terminal compatibility event.
- [x] Existing Mock stream output and cancellation regression tests pass.

## Dependencies

- Builds on `07-06-agent-provider-neutral-message-model` and the archived P0 mock-loop child.
- Must stabilize the Runtime/provider contract before `07-23-agent-runtime-integration` switches the production command.

## Out of Scope

- OpenAI wire-level tool compilation/parsing.
- Real ADW tool implementations.
- Frontend tool visualization or tool-event persistence.
