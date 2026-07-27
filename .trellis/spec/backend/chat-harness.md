# Chat Harness Guidelines

The Agent interaction region runs one in-process, provider-neutral async Runtime in `src-tauri/src/chat/`. It is a self-built harness: model protocol adapters normalize streams, the Runtime owns orchestration, scoped registries execute tools, and the command layer projects compatibility events.

Detailed model-layer rationale and code mapping live in `docs/agent-provider-neutral-message-model.md`. Agent Loop requirements and control-flow design live in `docs/agent-loop-design.md`. Read both before changing provider adapters, ADW context injection, tool-call blocks, tool execution, or multimodal content blocks.

## Ownership

Module layout under `src-tauri/src/chat/`:

- `mod.rs` — module entry.
- `model.rs` — backend-internal provider-neutral IR (`AgentRequest`, instructions, context blocks, agent messages, content blocks, provider capabilities). This does not cross IPC.
- `types.rs` — IPC contract types (`ChatStreamEvent`, `Message`, `ChatRequest`, optional `AgentContextInput`, `LlmError`). These cross the Tauri boundary and must stay synchronized with `src/types/contracts.ts`.
- `provider.rs` — the async `ModelProvider` boundary, deterministic `MockStreamer`, and `select_model_provider()`.
- `openai_model.rs` / `openai_request.rs` — OpenAI-compatible request compilation and stream normalization; they never execute tools.
- `loop_service.rs` / `loop_types.rs` / `tool_loop.rs` — the single async Agent Runtime, limits, cancellation, event projection, and serial tool-loop control.
- `adw_tools.rs` / `adw_tool_handlers.rs` — trusted scoped registry and five bounded read-only ADW tools.
- `service.rs` — `Conversation`/persistence helpers, `ChatSink`, production `run_agent`, and a thin text-only `run_chat` delegating wrapper.
- `commands.rs` — `start_chat` / `cancel_chat`, application-boundary provider and tool-scope construction, cancellation registry, persistence policy, and history commands.

Persistence (PR3) lives in `src-tauri/src/storage/chat_store.rs`, following the `task_store` pattern: free functions taking a `database_path: &Path`, parameterized SQL only, and `AppError` for failures. Tables `chat_sessions` / `chat_messages` are created by migration version 6 in `migrations.rs`.

## Coexistence With Existing Providers

The chat `ModelProvider` boundary does not replace the synchronous `SummaryProvider` / `CommitProvider` traits in `summary::provider` / `commit::provider`. Those remain one-shot services with rule fallbacks; Agent tools must reuse their service boundaries rather than modify those provider traits.

## Provider-Neutral Internal Model

The frontend IPC `ChatRequest` stays thin: messages, optional model, and optional application-selected Agent context. `service::run_agent` separates the final user turn and converts prior messages into the provider-neutral Runtime input before any provider adapter is called.

### 1. Scope / Trigger

- Trigger: any provider adapter or ADW context injection work in `src-tauri/src/chat/`.
- The internal IR is the semantic boundary between ADW chat state/context and provider wire protocols.
- OpenAI-compatible, Anthropic, Gemini, and future providers must compile from `AgentRequest`; they must not read frontend `ChatRequest` directly.

### 2. Signatures

- `AgentRequest { instructions, context, messages, config, metadata }`
- `InstructionBlock { text }`
- `ContextBlock { source, title, text, priority, visibility }`
- `AgentMessage { role: AgentRole, content: Vec<ContentBlock> }`
- `ContentBlock = Text | Context | ToolCall | ToolResult | Image | File`
- `ModelProvider::stream_step(req: AgentRequest, tools: Vec<ToolDefinition>, cancel: CancellationToken) -> BoxStream<ModelEvent>`
- `ModelProvider::capabilities() -> ProviderCapabilities`

### 3. Contracts

- `ChatRequest` is an IPC input only; it is converted at the service/provider boundary.
- `system` and `developer` IPC messages become `InstructionBlock`s.
- `user` and `assistant` IPC messages become ordered `AgentMessage`s.
- ADW context must be represented as `ContextBlock`, not flattened into ordinary user text at construction time.
- Provider adapters decide how to compile instructions/context:
  - OpenAI-compatible: instructions become system messages; context becomes a context user message ahead of conversation messages.
  - Anthropic native (future): instructions can become top-level system; context can become content blocks.
  - Gemini native (future): instructions can become `systemInstruction`; context can become `contents.parts`.

### 4. Validation & Error Matrix

- Unknown IPC role -> `LlmError::Failed` -> `ChatStreamEvent::Error { recoverable: true }`.
- Structured `tool` messages are internal Runtime history; unsupported role/content combinations return recoverable provider errors.
- Unsupported content block for a provider -> recoverable provider error naming the block kind.
- Missing API key -> still selects `MockStreamer`; no error.

### 5. Good/Base/Bad Cases

- Good: frontend sends text messages; service converts to `AgentRequest`; provider compiles from IR.
- Base: no context blocks; request still compiles as ordinary text chat.
- Bad: a provider adapter accepts `ChatRequest` directly, leaking IPC shape into provider-specific code.

### 6. Tests Required

- `ChatRequest` conversion preserves user/assistant order and moves system/developer into instructions.
- Instruction blocks and context blocks remain distinct.
- OpenAI-compatible compile emits separate instruction/context/messages in stable order.
- Unsupported roles/content blocks return recoverable errors.
- Existing mock streaming, cancellation, persistence, and OpenAI env fallback tests remain green.

### 7. Wrong vs Correct

#### Wrong

Passing `ChatRequest` directly into a provider adapter and letting each provider reinterpret free-form role/content strings.

#### Correct

Convert once into `AgentRequest`, then let each provider compile the same semantic IR into its own wire shape.

## Agent Loop Forward Contract

Agent Loop is the next control-flow layer on top of the provider-neutral model. The detailed design lives in `docs/agent-loop-design.md`; this section records the code-level constraints that future implementation must follow.

### 1. Layering

- Add loop orchestration in `src-tauri/src/chat/loop_service.rs` or an equivalently scoped module.
- Add tool registry/execution code in `src-tauri/src/chat/tools.rs` or an equivalently scoped module.
- Keep provider adapters focused on protocol compilation and stream normalization only.
- Do not execute ADW tools from `openai.rs`, future Anthropic/Gemini adapters, or `provider.rs`.
- Do not grow `commands.rs` into the loop engine. IPC commands may start/cancel a loop, but loop state belongs in the loop layer.

### 2. Required Loop Concepts

- `AgentLoopInput`: user message, optional session id, selected ADW context, loop config.
- `AgentLoopState`: conversation, instructions, context, step index, total tool calls, status.
- `LoopConfig`: max steps, max tool calls per step, max total tool calls, timeout, destructive-tool policy, tool-error policy.
- `LoopStopReason`: final answer, canceled, max steps, max tool calls, timeout, provider error, tool error, unsupported tool, confirmation required.
- `ModelEvent`: provider-neutral internal model stream event, including tool call start/delta/done.
- `ToolDefinition` / `ToolExecutionResult`: schema-bound tool contract and bounded result.

### 3. Safety Rules

- The model may only call tools returned by the active `ToolRegistry`.
- First auto-executable tools must be read-only.
- Write/destructive actions must return a confirmation proposal instead of executing.
- Every tool input must be schema-validated before execution.
- Every tool output must have a length budget before it is fed back into the model.
- Tool calls/results must be represented through `ContentBlock::ToolCall` and `ContentBlock::ToolResult`.

### 4. Tests Required

- Model-only loop path remains equivalent to current single-turn chat.
- Model-tool-model path appends tool call/result and reaches a final answer.
- Max-step and max-tool-call limits stop runaway loops with structured reasons.
- Unknown tool, invalid arguments, provider error, tool error, and cancellation are covered.
- Provider adapters are tested for event normalization but not for tool execution.

### 5. P0 Mock Loop Contract

#### Scope / Trigger

- Trigger: adding or changing the backend-only mock Agent Loop under `src-tauri/src/chat/`.
- P0 owns loop state, stop reasons, fake read-only tool execution, and internal IR updates. It does not add an IPC command, a provider tool-call parser, real ADW tools, write tools, or a database migration.

#### Signatures

- `run_agent_loop(input: AgentLoopInput, runtime: AgentLoopRuntime<'_>) -> AgentLoopOutput`
- `validate_tool_arguments(call: &ToolCall, input_schema_json: &str) -> Result<serde_json::Value, String>`

#### Contracts

- Resolve the active `ToolDefinition` before execution. Parse both the tool arguments and `input_schema_json`; P0 validates the supported schema subset: `type`, `enum`, object `required`, `properties`, and `additionalProperties: false`.
- When validation fails, do not call the registry. Append an error `ContentBlock::ToolResult` so a read-only loop may recover unless `stop_on_tool_error` is enabled.
- Bound `ToolExecutionResult.content` to `ToolDefinition.output_budget.max_chars` before appending it as `ContentBlock::ToolResult`; add a warning when truncation occurs.
- `LoopConfig.timeout_ms`, per-tool `timeout_ms`, and per-tool `max_calls_per_loop` are reserved P0 declarations. Do not claim they are enforced until the async provider/tool integration introduces the corresponding runtime checks.

#### Validation & Error Matrix

- Invalid arguments JSON or schema JSON -> error tool result; registry is not executed.
- Missing required property, wrong supported type, enum mismatch, or unexpected property -> error tool result; registry is not executed.
- Unknown tool -> `LoopStopReason::UnsupportedTool`.
- Confirmation/destructive tool -> `LoopStopReason::ConfirmationRequired`; registry is not executed.
- Output larger than its character budget -> truncated tool result with a warning, then the next model step receives only the bounded content.

#### Good / Base / Bad Cases

- Good: a registered read-only tool receives schema-valid arguments, returns bounded content, and the next model step produces the final answer.
- Base: schema `{}` allows any valid JSON value without requiring object fields.
- Bad: executing raw arguments without schema validation or feeding unbounded tool output back into the model.

#### Tests Required

- Assert model-only final text is also stored as assistant content.
- Assert invalid JSON and schema-invalid arguments append a tool result and skip registry execution.
- Assert a tool result exceeding its budget is truncated before the next `AgentRequest`.
- Assert cancellation before and during a model step returns `LoopStopReason::Canceled`.

#### Wrong vs Correct

**Wrong:** call `ToolRegistry::execute` after only parsing JSON, or append its raw result directly to the conversation.

**Correct:** resolve the definition, validate arguments against the supported schema contract, execute only safe tools, and bound the resulting content before the next model step.

## Async Agent Runtime Contract

### 1. Scope / Trigger

- Trigger: production or test code that streams a model step, runs the Agent Loop, projects loop events, or changes loop limits/cancellation.
- The Runtime consumes provider-neutral `ModelEvent`s. Provider wire parsing remains in adapters; tool execution remains in `ToolRegistry`.

### 2. Signatures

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

async fn run_agent_loop(
    input: AgentLoopInput,
    runtime: AgentLoopRuntime<'_>,
) -> AgentLoopOutput;
```

`AgentLoopRuntime` contains a `ModelProvider`, `ToolRegistry`, cancellation token, and optional compatibility event sink. `AgentLoopOutput` contains the stop reason, accumulated visible text, final state, and aggregated usage.

### 3. Contracts

- A no-tool chat is a one-step run through the same async Runtime.
- Only definitions with `visible_to_model = true` are passed, and only when `ProviderCapabilities.tools` is true.
- Text deltas may be forwarded incrementally; usage is summed across steps and emitted once before the single terminal compatibility event.
- Assistant tool calls and tool results stay as structured `ContentBlock`s between steps.
- Provider adapters never decide loop continuation and never execute tools.
- `LoopConfig.timeout_ms` is an overall Runtime deadline for model streaming; tool implementations add their own bounded execution in the production registry.

### 4. Validation & Error Matrix

- Empty user input -> `InvalidInput` and one recoverable compatibility error.
- Canceled token before/during a stream -> `Canceled`; no not-yet-started tool executes.
- Overall deadline reached -> `Timeout` / `AgentTimeout`.
- Provider stream build/event failure -> `ProviderError` preserving code/message/recoverability.
- Max-step/tool limits -> explicit stop reason and one terminal error.
- Confirmation/destructive definition -> `ConfirmationRequired`; registry is not executed.

### 5. Good / Base / Bad Cases

- Good: provider emits tool-call events, Runtime appends the call, executes a registered safe tool, appends its result, and streams the final model answer.
- Base: Mock provider emits text, usage, and done; Runtime produces the same visible local-first answer.
- Bad: a service consumes OpenAI chunks directly, a provider invokes the registry, or separate chat and loop orchestrators implement different cancellation semantics.

### 6. Tests Required

- Model-only and model-tool-model paths.
- Fragmented tool events assembling into structured calls.
- Cancellation before and during model streaming.
- Overall timeout plus max-step/per-step/total-tool limits.
- Aggregated multi-step usage and exactly one terminal compatibility event.
- Mock deltas/fallback and existing persistence-facing behavior remain green.

### 7. Wrong vs Correct

**Wrong:** keep `LlmStreamer -> ChatStreamEvent` as the production model contract while a second synchronous `LoopModel` drives tools.

**Correct:** providers stream normalized `ModelEvent`s into one async Runtime; a separate projection boundary converts Runtime progress/outcomes to the current IPC event shape.

## OpenAI-Compatible Tool Protocol

### 1. Scope / Trigger

- Trigger: changing OpenAI-compatible tool definitions, assistant tool-call history, tool-result messages, or streamed tool-call parsing.
- `openai_request.rs` owns request/message compilation; `openai_model.rs` owns `ModelProvider` streaming and event normalization; neither executes tools.

### 2. Signatures

```rust
fn build_openai_request_with_tools(
    request: AgentRequest,
    default_model: &str,
    tools: Vec<ToolDefinition>,
) -> Result<CreateChatCompletionRequest, LlmError>;
```

`OpenAiStreamer` implements `ModelProvider::stream_step` and advertises `ProviderCapabilities { tools: true, .. }`.

### 3. Contracts

- `ToolDefinition` compiles to an OpenAI function tool; invalid schema JSON fails before network I/O.
- Assistant `ContentBlock::ToolCall` compiles to `assistant.tool_calls`; tool-role `ContentBlock::ToolResult` compiles to a tool message with the same `tool_call_id`.
- Text-only requests omit the tools array. Tool-enabled requests use automatic tool choice and request streamed usage.
- Streamed calls are keyed by `(choice_index, tool_index)` and preserve provider call IDs while assembling split name/argument chunks.
- Stream completion emits exactly one `ToolCallDone` per complete call, followed by `Done`.

### 4. Validation & Error Matrix

- Invalid tool schema -> `LlmError::Failed` naming the tool.
- Unsupported role/content combination -> recoverable provider conversion error naming the block kind.
- Tool call missing ID or name at stream completion -> `AiProviderInvalidToolCall`, recoverable, no panic.
- Provider transport/API failure -> normalized `ModelEvent::Error`; cancellation -> `ModelEvent::Canceled`.

### 5. Good / Base / Bad Cases

- Good: two interleaved streamed function calls assemble by index into two stable calls with complete JSON arguments.
- Base: no tools and text-only messages compile and stream exactly as before.
- Bad: flatten tool results into user text, identify calls by arrival order alone, or execute registry code in `openai_model.rs`.

### 6. Tests Required

- Request serialization asserts function name/schema, assistant call ID, and matching tool-result ID.
- Split/interleaved chunk tests assert final call count, IDs, names, and complete arguments.
- Empty assistant text with valid tool calls succeeds.
- Invalid schema, unsupported blocks, and incomplete streamed calls return recoverable errors.

### 7. Wrong vs Correct

**Wrong:** parse OpenAI tool chunks in loop/service code or pass raw OpenAI message structs into `AgentLoopState`.

**Correct:** normalize provider chunks to `ModelEvent`, keep `ContentBlock::ToolCall/ToolResult` in the IR, and let the Runtime decide whether to execute and continue.

## Read-Only ADW Tool Registry

### 1. Scope / Trigger

- Trigger: registering production tools that read repository, diff, review-session, turn, or context-pack data.
- Construct `AdwToolRegistry` per Agent run from a trusted `ToolScope`; never expose arbitrary repository/database roots as model arguments.

### 2. Signatures

```rust
ToolScope::new(
    repository_path: Option<PathBuf>,
    database_path: PathBuf,
    review_session_id: Option<String>,
    turn_id: Option<String>,
) -> Result<ToolScope, AppError>;

trait ToolRegistry: Send + Sync {
    fn list_definitions(&self) -> Vec<ToolDefinition>;
    fn execute(&self, call: &ToolCall) -> ToolExecutionResult;
}
```

### 3. Contracts

- Stable read-only names: `get_repository_status`, `get_file_diff`, `get_review_session`, `get_turn_detail`, `build_context_pack`.
- Registry definitions are scope-gated: repository tools require repository scope; session/turn tools require the corresponding selected IDs.
- Repository status/diff reuse `repository::status` / `repository::diff`; session/turn tools reuse storage services.
- File arguments are repository-relative only. Reject absolute paths, `..`, and existing ancestors that canonicalize outside the selected repository.
- Review sessions must canonicalize to the selected repository; turns are loaded only under the scoped session.
- Tool content is truncated to each definition's character budget with a warning. Context packs compose existing evidence under a total budget.
- Synchronous Git/SQLite execution enters `tokio::task::block_in_place` on the production multi-thread Runtime; current-thread tests execute directly.

### 4. Validation & Error Matrix

- Missing repository/session/turn scope -> structured validation tool error.
- Turn without session in `ToolScope::new` -> validation error.
- Invalid arguments JSON/schema -> tool error; service is not called.
- Absolute/traversal/symlink-escape path -> validation tool error.
- Session repository mismatch or turn/session mismatch -> error result without data leakage.
- Oversized output -> successful bounded result plus truncation warning.

### 5. Good / Base / Bad Cases

- Good: scoped file diff validates `src/lib.rs`, reuses the diff service, and returns bounded content plus structured JSON.
- Base: no repository scope produces an empty registry, preserving text-only chat.
- Bad: accept a model-supplied repository root, run raw SQL/Git in the registry, or return unbounded evidence.

### 6. Tests Required

- Definition visibility for no-repository, repository, session, and turn scopes.
- Repository-status/file-diff success plus traversal/out-of-scope rejection.
- Review-session/turn success and cross-repository ownership rejection.
- Context-pack composition and deterministic total-budget truncation.
- Invalid JSON arguments and production registry execution on a multi-thread Tokio runtime.

### 7. Wrong vs Correct

**Wrong:** define `get_file_diff(repositoryPath, filePath)` and trust both model arguments.

**Correct:** inject canonical repository scope from the application boundary and let the model provide only a validated relative `filePath`.

## Production Runtime Integration

### IPC And Application Boundary

- Keep `start_chat(req, on_event)` and `cancel_chat(generation_id)` stable. The event union remains exactly `delta | usage | done | error | canceled`; tool events never cross IPC.
- `ChatRequest.agentContext` is optional and camelCase. Its optional fields are `repositoryPath`, `reviewSessionId`, and `turnId`; callers that omit it remain compatible and receive an `EmptyToolRegistry`.
- `V2Workbench` supplies the currently selected repository/session/turn to `AgentView` without adding model-editable paths or visible controls.
- The Tauri command constructs `ToolScope` and `AdwToolRegistry`. Providers receive only registry definitions; model arguments never choose repository/database/session ownership scope.
- Both `MockStreamer` and `OpenAiStreamer` implement `ModelProvider` and enter `service::run_agent -> run_agent_loop`. `run_chat` is only a thin empty-registry wrapper.

### Local-First And Cancellation

- Missing `ADW_LLM_API_KEY` selects `MockStreamer`; no network or credential is required.
- `start_chat` allocates a monotonic generation id, registers a `CancellationToken`, spawns one bounded Runtime task so the command returns the id immediately, and keeps the channel/provider/registry alive in that task.
- `cancel_chat` cancels the token. Runtime checks cancellation during model streaming and before each serial tool call; no subsequent tool starts after cancellation.
- Runtime emits exactly one terminal compatibility event. The spawned task always removes its cancellation-registry entry after the Runtime returns.

### Runtime Outcome And Persistence

- Text deltas stream immediately. Runtime aggregates usage across all model steps and emits it once before the terminal event.
- `FinalAnswer` maps to `done`; `Canceled` maps to `canceled`; all other stop reasons map through the deterministic compatibility error matrix in `loop_events.rs`.
- Intermediate tool calls/results remain structured backend Runtime history and are not written to the chat persistence schema.
- The command persists non-empty completed text and non-empty canceled partial text. Error outcomes and empty assistant output are skipped.
- Persistence is best-effort: database preparation/write failures do not convert a successful local-first stream into a Runtime failure.

### Async Runtime

- Use Tauri's Tokio runtime; do not add a separate `#[tokio::main]`.
- `Channel::send` is synchronous and non-blocking. The compatibility sink may call it directly.
- Tools execute serially in the first release. Read-only handlers use bounded blocking execution where required; destructive tools are not registered.

### Testing

Required integration evidence includes:

- Mock and model-tool-model flows through the service Runtime path.
- Optional Agent-context camelCase deserialization and no-context backward compatibility.
- Exactly one terminal event, aggregated usage, and no frontend tool events.
- Cancellation before/during models and between serial tool calls.
- Stable provider/timeout/limit/unsupported-tool/confirmation/tool error projection.
- Done/Canceled/Error persistence behavior, scoped registry ownership/path checks, and Mock fallback.
- Full Rust tests, `cargo fmt --check`, Clippy, frontend type-check, lint, and production build.
