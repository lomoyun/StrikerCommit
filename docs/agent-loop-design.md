# Agent Loop Design

## 目标

Agent Loop 是 Agent 模块从“单轮流式对话”升级到“可调用受控工具的多步智能体”的控制流层。

它负责：

1. 把用户消息加入对话上下文。
2. 带着 instructions、ADW context、历史消息请求模型。
3. 如果模型要求调用工具，执行允许的工具。
4. 把工具结果追加回内部上下文。
5. 继续请求模型。
6. 直到模型给出最终回答、用户中止、达到配置限制、工具失败或 provider 失败。

Agent Loop 不属于 OpenAI/Anthropic/Gemini adapter。provider adapter 只负责协议翻译；loop 负责控制流、停止条件、工具安全和状态推进。

```text
用户输入 / ADW Context
  -> AgentLoop
    -> AgentRequest
    -> LlmStreamer(provider adapter)
    -> ModelEvent / ToolCall
    -> ToolRegistry / ToolExecutor
    -> ToolResult
    -> AgentRequest
    -> ...
  -> FinalAnswer / Canceled / Stopped / Error
```

## 需求目标和产品边界

Agent Loop 的产品目标不是“让模型拥有任意执行能力”，而是让 Agent 能在受控范围内读取 ADW 已经掌握的事实，并用多步推理生成更可靠的回答。

### 目标用户场景

1. 用户在 Agent 面板里问“这次变更主要风险是什么？”
   - Loop 可读取当前仓库状态、相关 diff、review session 摘要。
   - 如果模型需要更多证据，可继续调用只读工具补上下文。
   - 最终回答应说明依据，而不是泛泛推测。

2. 用户问“上一轮命令失败的原因是什么？”
   - Loop 可读取指定 turn 的命令、输出、修改文件和 bounded event。
   - 工具结果作为 `ToolResult` 回灌，再由模型形成总结。

3. 用户问“帮我检查这个文件的改动是否符合任务目标。”
   - Loop 可读取当前 PRD / context pack / file diff。
   - 第一版只回答和引用事实，不自动改文件。

4. 用户点击停止。
   - 正在进行的 provider stream 应尽快取消。
   - 未开始的工具调用不再执行。
   - UI 能拿到 `canceled` 或明确 stop reason。

### MVP 成功定义

- 一个用户请求可以完成“模型 -> 只读工具 -> 模型 -> 最终回答”的闭环。
- 没有工具调用时，行为与当前 `service::run_chat` 单轮对话一致。
- 所有自动执行能力都来自 registry 中注册的 read-only tools。
- 写操作、shell、git checkout/commit、PRD 自动修改不进入第一版自动执行范围。
- 每一次停止都有结构化原因，可被测试断言，也可被 UI 展示。

### 非目标

- 第一版不做任意 shell command tool。
- 第一版不自动写文件、不自动提交 git、不切换分支。
- 第一版不要求新增 Anthropic/Gemini native 网络 adapter。
- 第一版不强制改 SQLite schema；loop event 持久化可以第二阶段做。
- 第一版不要求 UI 完整回放工具过程；后端 loop 正确性优先。

## 为什么需要独立 Loop 层

当前 `service::run_chat` 是单次模型请求：

```text
ChatRequest -> AgentRequest -> LlmStreamer::stream -> ChatStreamEvent
```

这适合纯对话，但不适合工具调用。工具调用引入了新的控制流：

- 模型输出可能不是最终回答，而是 tool call。
- 一次用户请求可能触发多次模型请求。
- 工具结果必须追加回 conversation，再交给模型继续推理。
- 必须有 max steps、max tool calls、timeout、cancel 等停止条件。
- 工具安全策略不能交给 provider adapter 决定。

因此需要新增 loop 层：

```text
service::run_chat_once  // 单次模型请求能力
loop_service::run_agent_loop  // 多步模型 + 工具循环
```

## 设计边界

| 层 | 职责 | 不应该做 |
|---|---|---|
| `chat::model` | 定义 provider-neutral IR：message、context、tool call/result blocks | 不执行工具，不知道 provider wire shape |
| `chat::provider` | 定义 provider trait、能力声明、provider selection | 不实现 agent loop，不直接调用 ADW 工具 |
| `chat::openai` / future adapters | 编译 IR 到 provider request，解析 provider stream | 不决定工具安全策略，不写 loop 状态 |
| `chat::loop_service` | 控制循环、停止条件、状态推进、工具结果追加 | 不写具体工具业务逻辑 |
| `chat::tools` | 工具注册、参数校验、执行、结果标准化 | 不请求模型，不控制循环 |
| `chat::commands` | Tauri IPC 命令、cancel registry、channel 生命周期 | 不堆积复杂循环细节 |

### 分层原则

- `loop_service` 只组合模型、上下文和工具，不知道具体 provider 的 HTTP 协议。
- `tools` 只暴露受控能力，不直接拼 prompt，也不决定下一轮是否请求模型。
- `provider adapter` 只把 `AgentRequest` 编译成供应商协议，再把供应商输出归一化为内部事件。
- `commands` 只处理 IPC 生命周期、取消 token、channel 输出和持久化调度。
- `model` 是这些层之间共享的语义合同；工具调用和工具结果必须回到 `ContentBlock`，不能以临时字符串绕过 IR。

## 核心需求

### 1. Loop 输入

第一版建议新增后端内部输入：

```text
AgentLoopInput
  user_message: String
  session_id?: String
  selected_context?: AgentContextSelection
  config: LoopConfig
```

`AgentContextSelection` 用来描述 UI 当前选择，而不是直接传 provider prompt：

```text
AgentContextSelection
  repository_path?: String
  review_session_id?: String
  turn_id?: String
  file_path?: String
  include_diff?: bool
  include_context_pack?: bool
```

后端根据 selection 组装 `ContextBlock`。前端不直接组装 `ContextBlock`。

输入要求：

- `user_message` 不能为空，空白输入在 command/service 边界返回可恢复错误。
- `session_id` 用于恢复历史；未知 session 可以降级为新会话，但必须记录 warning 或 stop reason。
- `selected_context` 只表达选择意图，不表达 provider prompt。后端负责把它解析为 `ContextBlock`。
- `config` 可以由默认值补齐，避免前端必须知道所有 loop 限制。
- 第一版可以在现有 chat command 之外新增 loop command，也可以先在后端测试中直接调用 `run_agent_loop`；不要为了 loop 初版强行改变现有 `ChatRequest`。

### 2. Loop 状态

Loop 内部状态应结构化：

```text
AgentLoopState
  conversation: Vec<AgentMessage>
  instructions: Vec<InstructionBlock>
  context: Vec<ContextBlock>
  step_index: u32
  total_tool_calls: u32
  status: running | final | canceled | stopped | error
```

状态推进规则：

1. 用户消息追加为 `AgentMessage(User, Text(...))`。
2. 每一轮模型响应先收集 assistant text 和 tool calls。
3. 如果有 assistant text，可以作为 partial assistant message 暂存。
4. 如果有 tool calls，追加 `ContentBlock::ToolCall`。
5. 工具执行完成后追加 `ContentBlock::ToolResult`。
6. 带着更新后的 conversation 再发下一轮模型请求。

状态维护要求：

- `conversation` 是 loop 的唯一对话事实来源，不能在 provider adapter 内部私自补历史。
- `instructions` 和 `context` 每轮请求都应显式传入 `AgentRequest`，由 adapter 决定如何编译。
- `step_index` 表示已发起的模型请求次数，初始为 0，每次模型 step 完整结束后推进。
- `total_tool_calls` 在 tool call 被接受进入执行队列时递增，而不是工具执行成功后才递增。
- assistant 文本和 tool calls 同时出现时，二者都要保留；不要因为出现 tool call 就丢弃 assistant partial text。

### 3. 状态机

Loop 应有明确状态机，避免散落的 bool 标志：

```text
Idle
  -> RunningModel
  -> ExecutingTools
  -> RunningModel
  -> Final | Stopped | Canceled | Error
```

推荐状态：

```text
AgentLoopStatus
  idle
  runningModel
  executingTools
  final
  stopped
  canceled
  error
```

状态转换规则：

| From | Trigger | To | 说明 |
|---|---|---|---|
| `idle` | 用户消息入队 | `runningModel` | 初始化 conversation/context/config |
| `runningModel` | provider 返回 final text 且无 tool call | `final` | 输出最终回答 |
| `runningModel` | provider 返回 tool calls | `executingTools` | 先校验工具名、参数和安全等级 |
| `runningModel` | provider error | `error` | 返回 `providerError` |
| `executingTools` | 所有工具完成且未触发停止 | `runningModel` | 追加 tool results 后进入下一轮 |
| `executingTools` | confirmation required | `stopped` | 返回 proposal，不执行写操作 |
| 任意运行态 | cancel token 触发 | `canceled` | 尽快停止后续动作 |
| 任意运行态 | 超过配置限制 | `stopped` | 带结构化 `LoopStopReason` |

### 4. Loop 配置

停止条件必须是显式配置，不要依赖 provider 自己停止：

```text
LoopConfig
  max_steps: u32              // default: 8
  max_tool_calls_per_step: u32 // default: 8
  max_total_tool_calls: u32   // default: 32
  timeout_ms?: u64
  allow_destructive_tools: bool // default: false
  stop_on_tool_error: bool     // default: false for read-only tools
  allow_unknown_tools: bool    // default: false
```

第一版默认：

- `max_steps = 8`
- `max_tool_calls_per_step = 8`
- `max_total_tool_calls = 32`
- `allow_destructive_tools = false`
- `stop_on_tool_error = false`
- `allow_unknown_tools = false`

配置要求：

- 默认值在后端定义，前端只传需要覆盖的字段。
- `max_steps = 0` 应视为配置错误，不能进入 loop。
- `timeout_ms` 同时覆盖模型请求和工具阶段的总耗时。
- 任何会扩大权限的配置都不能只靠前端传参打开；后端必须检查工具安全等级和全局策略。

### 5. 停止原因

Loop 输出必须携带结构化停止原因：

```text
LoopStopReason
  finalAnswer
  canceled
  maxStepsReached
  maxToolCallsReached
  timeout
  providerError
  toolError
  unsupportedTool
  confirmationRequired
```

这些原因用于：

- UI 展示“为什么停了”
- 测试断言
- 后续 session history / turn event 记录
- 区分 recoverable vs non-recoverable

停止原因要求：

- `finalAnswer` 是正常终止，不是错误。
- `canceled` 是用户动作或 cancel token 触发，不应被包装成 provider error。
- `confirmationRequired` 必须携带 proposal 信息，UI 才能要求用户确认。
- `providerError` 和 `toolError` 应保留 recoverable 标志。
- `maxStepsReached` / `maxToolCallsReached` 必须保留当前 step 和 call count，便于调试。

### 6. 模型事件

当前 `ChatStreamEvent` 面向 UI，只有 delta/usage/done/error/canceled。Agent Loop 需要 provider-neutral 的内部模型事件，表达 tool call：

```text
ModelEvent
  Delta { text }
  ToolCallStart { id, name }
  ToolCallDelta { id, arguments_delta }
  ToolCallDone { id, name, arguments_json }
  Usage { input_tokens, output_tokens }
  Done
  Error { code, message, recoverable }
  Canceled
```

provider adapter 负责把 OpenAI/Anthropic/Gemini 的流式工具调用协议统一成 `ModelEvent`。

第一版如果不想改 UI contract，可以先内部消费 `ModelEvent`，再把用户可见部分转成现有 `ChatStreamEvent`。后续 UI 要展示工具过程时，再扩展 IPC event。

模型事件要求：

- provider adapter 输出的 tool call 必须有稳定 `id`。provider 没给 id 时，adapter 需要生成本轮内稳定 id。
- `ToolCallDelta` 只在 provider 流式输出参数时使用；loop 层负责累计成完整 `arguments_json`。
- `Done` 不等于 final answer；如果本轮包含 tool calls，`Done` 只表示当前模型 step 完成。
- `Error` 必须能转换为现有 `ChatStreamEvent::Error`，以保持第一版 UI 兼容。

## Tool 设计

### ToolRegistry

工具必须通过 registry 注册，模型不能调用任意命令：

```text
ToolRegistry
  list_definitions() -> Vec<ToolDefinition>
  execute(call: ToolCall) -> ToolExecutionResult
```

Registry 要求：

- 工具名全局唯一，使用稳定 snake_case。
- `list_definitions()` 返回的是模型可见 schema，不应包含内部文件路径、数据库路径或秘密信息。
- `execute()` 必须先做 schema 校验，再进入具体工具逻辑。
- registry 可以按 workspace/session 动态构造，避免把无关工具暴露给模型。
- 第一版工具执行可以串行；并行执行必须等有明确顺序/预算策略后再引入。

### ToolDefinition

每个工具要有明确 schema 和安全等级：

```text
ToolDefinition
  name: String
  description: String
  input_schema_json: String
  safety: readOnly | requiresConfirmation | destructive
  output_budget: ToolOutputBudget
```

推荐补充字段：

```text
ToolDefinition
  timeout_ms: u64
  max_calls_per_loop: u32
  visible_to_model: bool
```

`visible_to_model = false` 的工具只能由后端内部调用，不进入 provider tool definition。

安全等级含义：

- `readOnly`: 可在 loop 中自动执行。
- `requiresConfirmation`: 模型只能生成 proposal，必须用户确认后执行。
- `destructive`: 第一版不注册；后续也必须有强确认和边界验证。

### ToolExecutionResult

工具结果不能只是一段字符串，应保留结构：

```text
ToolExecutionResult
  call_id: String
  name: String
  status: success | error | confirmationRequired
  content: String
  structured_json?: String
  warning?: String
```

工具结果要求：

- `content` 是给模型继续推理的 bounded text。
- `structured_json` 是给 UI/调试/后续持久化用的结构化结果，不应无界增长。
- `warning` 用于表达“结果被截断”“session 不存在”“diff 太大”等非致命问题。
- 工具错误默认也要追加为 `ToolResult`，让模型有机会修正参数或解释失败；只有严重错误或配置要求时才停止 loop。

转换回模型上下文时：

```text
ContentBlock::ToolResult {
  id: call_id,
  content
}
```

### 第一版工具范围

MVP 只开放 read-only tools：

1. `get_repository_status`
   - 输入：`repository_path`
   - 输出：branch、head、dirty、changed files summary

2. `get_review_session`
   - 输入：`review_session_id`
   - 输出：session shell/summarized state

3. `get_turn_detail`
   - 输入：`review_session_id`, `turn_id`
   - 输出：turn summary、commands、changed files、bounded events

4. `get_file_diff`
   - 输入：`repository_path` 或 `review_session_id`, `path`
   - 输出：bounded diff 或 warning

5. `get_context_pack`
   - 输入：当前 context pack id 或 active pack
   - 输出：curated snippets and provenance

不纳入第一版：

- 写文件
- 删除文件
- 修改数据库/持久化业务状态
- git commit
- git checkout/switch
- 自动修改任务/PRD
- shell 命令执行

## 上下文组装需求

Agent Loop 不应该把 UI 选择直接拼成 prompt，而应该通过 context assembler 生成 `ContextBlock`：

```text
AgentContextSelection
  -> ContextAssembler
  -> Vec<ContextBlock>
  -> AgentRequest.context
```

组装要求：

- 每个 `ContextBlock` 必须包含 `source`、`title`、`text`、`priority`。
- 大型 diff、日志、命令输出必须裁剪，并在 text 或 warning 中标明裁剪。
- 多个来源冲突时，不在 assembler 阶段做“事实裁判”；保留来源，让模型和 UI 可以追踪。
- Context 的顺序应稳定：高优先级规则/用户选择优先，长尾材料靠后。
- 后续需要 token budget 时，优先裁剪低优先级 context，而不是裁剪用户消息。

第一版可以先支持：

- 当前 repository status
- 用户选中的 review session 摘要
- 用户选中的 turn 摘要
- 指定文件 diff
- 当前 context pack

## Loop 算法

推荐伪代码：

```text
run_agent_loop(input, registry, provider, cancel):
  state = initialize_state(input)

  while true:
    if cancel.cancelled:
      return canceled(state)

    if state.step_index >= config.max_steps:
      return stopped(maxStepsReached, state)

    request = build_agent_request(state, registry.tool_definitions())
    model_result = run_model_step(request, provider, cancel)

    if model_result.error:
      return error(providerError, state)

    append_assistant_text(state, model_result.assistant_text)
    append_tool_calls(state, model_result.tool_calls)

    if model_result.tool_calls.is_empty():
      return final_answer(state)

    if exceeds_tool_limits(state, model_result.tool_calls):
      return stopped(maxToolCallsReached, state)

    for call in model_result.tool_calls:
      result = registry.execute(call)
      append_tool_result(state, result)

      if result.status == confirmationRequired:
        return stopped(confirmationRequired, state)

      if result.status == error and config.stop_on_tool_error:
        return stopped(toolError, state)

    state.step_index += 1
```

算法细节：

- `build_agent_request` 每轮都从 `AgentLoopState` 重新构造，不复用上一轮 provider request。
- `run_model_step` 只负责把 provider stream 收敛成 `ModelStepOutput`，不执行工具。
- `append_assistant_text` 应避免空字符串消息；只有有文本或 tool call 时才追加 assistant message。
- `append_tool_calls` 和 `append_tool_result` 要保留 call id，保证结果能对应到模型发起的调用。
- 进入下一轮前必须重新检查 cancel、step limit、tool limit。

推荐中间结果结构：

```text
ModelStepOutput
  assistant_text: String
  tool_calls: Vec<ToolCall>
  usage?: TokenUsage
  terminal: done | canceled | error

ToolCall
  id: String
  name: String
  arguments_json: String
```

## 输出和 UI 事件

第一版可以先保持 UI 只看到文本流和最终状态：

```text
ChatStreamEvent
  delta
  usage
  done
  error
  canceled
```

但为了后续工具可视化，应准备扩展：

```text
AgentLoopEvent
  assistantDelta
  toolCallStarted
  toolCallFinished
  toolResult
  loopStopped
  finalAnswer
  error
  canceled
```

前端展示建议：

- assistant 文本照常流式显示
- 工具调用显示为可折叠步骤
- 工具结果默认摘要，允许展开
- 停止原因明确显示
- 需要用户确认的 action 显示为 proposal，而不是自动执行

### IPC 兼容策略

建议分两步：

1. 后端先实现 `AgentLoopEvent` 内部类型，并在 loop tests 中验证完整事件。
2. UI 需要展示工具步骤时，再扩展 IPC contract 和 TypeScript mirror。

在未扩展 IPC 前：

- `assistantDelta` 可转换成现有 `ChatStreamEvent::Delta`。
- `finalAnswer` 可转换成现有 `ChatStreamEvent::Done`。
- `canceled` 可转换成现有 `ChatStreamEvent::Canceled`。
- `error/stopped` 可转换成 `ChatStreamEvent::Error`，message 中包含 stop reason。
- tool events 可以暂时只进入测试和日志，不跨 IPC。

## 持久化设计

当前 `chat_sessions/chat_messages` 只保存 user/assistant 文本。Agent Loop 会引入 tool call/result 历史，建议分两阶段：

### 阶段 1：不改 DB schema

- 最终回答仍保存为 assistant message。
- 工具过程只在本轮 UI 内展示或作为 bounded text 摘要追加。
- 适合先验证 loop 控制流。

### 阶段 2：扩展事件表

新增类似：

```text
chat_events
  id
  session_id
  sequence
  kind
  title
  content
  structured_json
  created_at
```

用于保存：

- model tool call
- tool result
- loop stop reason
- provider error
- confirmation proposal

持久化要求：

- 阶段 1 不能因为 loop event 未落库而影响最终回答保存。
- 阶段 2 的 `chat_events.sequence` 必须能和 `chat_messages.sequence` 对齐，便于历史回放。
- provider/tool 错误不应写成 assistant 最终回答，除非 UI 明确把它当作可见失败消息。
- 需要用户确认的 proposal 必须可恢复，否则用户刷新后会丢失待确认动作。

## 安全边界

Agent Loop 必须默认安全：

1. 模型只能调用 registry 中注册的工具。
2. 第一版只自动执行 read-only tools。
3. 写操作只能产生 proposal，不能自动执行。
4. 所有工具参数必须按 schema 校验。
5. 工具输出必须有长度预算，避免大 diff 无限回灌。
6. 工具错误应作为 tool result 反馈给模型，除非配置要求立即停止。
7. cancel token 必须同时中止 provider stream 和未开始的后续工具调用。
8. provider/tool 失败不能破坏本地 workspace 状态。

## 失败场景

| 场景 | 行为 |
|---|---|
| 模型输出未知工具名 | 追加 unsupportedTool 结果或停止，取决于配置。 |
| 模型输出非法 JSON 参数 | 返回 tool error，允许模型修正一次；超过 step 限制则停止。 |
| 工具执行失败 | 追加 error tool result；read-only 默认可继续，严重错误可停止。 |
| 模型持续调用工具不回答 | `max_steps` / `max_total_tool_calls` 停止。 |
| 用户点击停止 | 立即 cancel provider；未开始的工具不执行；已执行中的 read-only 工具应尽快返回。 |
| 工具要求确认 | 停止 loop，返回 confirmationRequired proposal。 |
| provider mid-stream error | 返回 providerError，不持久化未完成最终回答。 |

## 测试矩阵

第一版至少覆盖这些后端测试：

| 测试类别 | 场景 | 期望 |
|---|---|---|
| 无工具路径 | mock provider 只返回文本 | 输出 final answer，等价当前单轮 chat |
| 单工具路径 | provider 请求 read-only tool 后再回答 | tool call/result 进入 conversation，最终回答返回 |
| 多步路径 | provider 连续两轮请求工具 | step/count 正确推进 |
| max steps | 模型持续请求工具 | 停止为 `maxStepsReached` |
| max tool calls | 单轮或总调用数超限 | 停止为 `maxToolCallsReached` |
| unknown tool | 工具名未注册 | 不 panic，返回 `unsupportedTool` 或 error tool result |
| bad arguments | JSON 非法或 schema 不匹配 | 返回 tool error，允许模型修正 |
| tool error | read-only 工具失败 | 追加 error tool result 或按配置停止 |
| confirmation | requiresConfirmation 工具 | 不执行，返回 `confirmationRequired` |
| cancel | provider 阶段 cancel | 返回 canceled，不继续工具 |
| cancel | tool 阶段 cancel | 未开始工具不执行，状态为 canceled |
| provider error | mid-stream error | 返回 `providerError` |

测试实现建议：

- 用 `MockLoopProvider` 输出预设 `ModelEvent` 序列。
- 用 `FakeToolRegistry` 记录收到的 tool calls，并返回预设结果。
- 不依赖真实网络、不依赖真实 git 仓库，read-only ADW tools 到 PR3 再接入集成测试。

## MVP 切分

### PR1：Loop 类型和 mock loop

- 定义 `LoopConfig`、`LoopStopReason`、`ModelEvent`、`ToolDefinition`、`ToolExecutionResult`。
- 增加 `loop_service.rs`。
- 用 mock provider/tool 测试多步循环。
- 不接真实 ADW 工具。

### PR2：Provider tool-call event 编译

- OpenAI-compatible adapter 支持 tool call streaming -> `ModelEvent`。
- `AgentRequest` 编译时携带 tool definitions。
- 不改变 UI，先由测试验证。

### PR3：接 read-only ADW tools

- 注册 `get_repository_status`、`get_file_diff` 等只读工具。
- 加参数校验和输出预算。
- 工具错误转成 tool result。

### PR4：UI 展示工具过程

- 扩展 IPC event 或新增 loop command。
- UI 显示 tool call / result / stop reason。
- 保持 stop 按钮能中止 loop。

### PR5：持久化 loop events

- 设计并迁移 `chat_events` 或等价事件表。
- 历史会话能回放工具过程。

## 实现顺序建议

1. 先把 `LlmStreamer` 的内部事件能力拆出来：保留现有 `ChatStreamEvent` 输出，同时新增 provider-neutral `ModelEvent` 类型。
2. 新增 `loop_service.rs`，只依赖 mock provider 和 fake registry，验证 loop 状态机。
3. 扩展 `ContentBlock::ToolCall` / `ToolResult` 的测试，确保 tool result 能重新进入下一轮 `AgentRequest`。
4. 再接 OpenAI-compatible tool call 编译和解析。
5. 最后接真实 read-only ADW tools 和 UI 展示。

不要一开始就同时改 provider、tools、UI、DB。Loop 的核心风险在状态机和安全边界，应先用 mock 测透。

## 验收标准

- 单个用户请求可以触发：模型 -> 工具 -> 模型 -> 最终回答。
- 没有工具调用时，行为与当前单轮 chat 一致。
- cancel 可以停止 loop。
- 超过 `max_steps` 会停止并返回明确原因。
- 未知工具/非法参数不会 panic。
- read-only 工具可自动执行；写操作不会自动执行。
- provider adapter 不直接执行工具。
- tool results 通过内部 IR 追加回模型上下文。
- 所有 loop 分支有单元测试覆盖。
- 第一版不会新增任何可自动执行的写操作。
- 文档、PRD、backend spec 与代码入口保持一致。

## 当前和代码层的关系

当前已有基础：

- `ContentBlock::ToolCall` / `ToolResult` 已在 `src-tauri/src/chat/model.rs` 预留。
- `ProviderCapabilities.tools` 已在 `ProviderCapabilities` 中预留。
- `LlmStreamer` 已接收 `AgentRequest`，provider 不再直接读 `ChatRequest`。
- `service::run_chat` 仍是单轮模型调用入口。

后续实现时新增：

- `src-tauri/src/chat/loop_service.rs`
- `src-tauri/src/chat/tools.rs`
- `src-tauri/src/chat/loop_tests.rs`
- `src-tauri/src/chat/model_event.rs` 或等价内部事件定义
- 必要时新增 IPC loop event 类型和 TS mirror

不要把 Agent Loop 合并进：

- `openai.rs`
- `provider.rs`
- `commands.rs` 的单个巨型 command

Loop 是控制流层，provider 是协议层，tools 是受控能力层。

## 待决策问题

当前建议默认选择如下，如果后续没有反对，可以按这个方向实现：

1. **入口策略**：先新增后端 `run_agent_loop`，UI command 后置。
   - 原因：先验证状态机和安全边界，降低 UI/IPC 联动成本。

2. **工具执行策略**：第一版串行执行工具。
   - 原因：结果顺序稳定，便于调试和回灌模型；并行执行后续再做。

3. **工具错误策略**：read-only 工具错误默认作为 `ToolResult` 反馈给模型，严重错误或超限才停止。
   - 原因：模型有机会修正参数；也避免一个非关键 context tool 失败就中断整体回答。

4. **持久化策略**：第一版不改 DB schema，只保存最终 assistant 文本。
   - 原因：先证明 loop 正确，再做历史回放事件表。

5. **写操作策略**：所有写操作只生成 proposal，不自动执行。
   - 原因：Agent Loop 的第一条安全边界必须稳定，否则后续很难审计。
