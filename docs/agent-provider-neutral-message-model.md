# Agent Provider-Neutral Message Model

## 目标

Agent 模型层用于把 ADW 内部理解的“智能体交互语义”固定下来，再由不同供应商 adapter 翻译成各自的协议格式。

不要让 OpenAI、Anthropic、Gemini 的 wire shape 直接成为 ADW 的内部模型。外部协议会变化，且三家对 system、context、content parts、tool result 的表达方式不同；ADW 需要先保存自己的语义边界，再做 provider 编译。

当前第一版范围：

- 文本对话
- 后端内部 instructions/context/message IR
- OpenAI-compatible adapter 迁移到 IR 编译
- Anthropic/Gemini 暂不做网络实现，只保留清晰扩展边界

下一层 Agent Loop 设计见 [`agent-loop-design.md`](agent-loop-design.md)。Loop 会正式启用 tool call/tool result blocks，但仍应通过本文件定义的内部 IR 进入 provider adapter。

## 为什么模型层重要

没有模型层时，最容易出现三类问题：

1. **Provider 协议泄漏到业务层**
   `Message { role, content }` 看起来通用，实际偏向 OpenAI ChatCompletion。后续接 Anthropic/Gemini 时，业务层会被迫知道每家 provider 的 system/context 放置规则。

2. **Context 语义丢失**
   ADW 的当前 Diff、Session、Turn、Fact Chain、Context Pack 都是“事实材料”，不是用户新发的一句话。如果提前拼成普通 user message，后续很难做裁剪、来源追踪、过期检测和引用展示。

3. **未来工具调用和多模态会变成大改**
   工具调用、工具结果、图片、文件不是纯字符串。如果内部一直只有 `content: String`，后续每个 provider adapter 都要重新发明一套解析和降级逻辑。

所以当前设计遵循一个原则：

```text
ADW 业务语义 -> 内部 AgentRequest IR -> Provider adapter -> 外部供应商协议
```

## 当前代码对应关系

| 设计概念 | 当前代码 | 说明 |
|---|---|---|
| IPC 输入 | `src-tauri/src/chat/types.rs` `ChatRequest` / `Message` | 前端传入的轻量 contract。仍保持 `messages[] + model?`，不暴露内部 IR。 |
| 内部 IR | `src-tauri/src/chat/model.rs` `AgentRequest` | Provider-neutral 请求模型。provider 只能从这里编译请求。 |
| 行为规则 | `InstructionBlock` | system/developer 类规则，表示模型必须遵守的约束。 |
| ADW 事实材料 | `ContextBlock` | 当前仓库、Session、Turn、Diff、Fact Chain、Context Pack 等事实上下文的承载结构。 |
| 对话历史 | `AgentMessage` | 用户/助手对话历史，role 是内部枚举，不再是自由字符串。 |
| 内容块 | `ContentBlock` | 当前实现 text/context，预留 toolCall/toolResult/image/file。 |
| 生成配置 | `GenerationConfig` | provider-neutral config，目前承载 `model`。 |
| provider 能力 | `ProviderCapabilities` | 声明 provider 支持 text/context/tools/multimodal 的能力。 |
| provider 抽象 | `src-tauri/src/chat/provider.rs` `LlmStreamer` | 接收 `AgentRequest`，返回 `ChatStreamEvent` stream。 |
| OpenAI 编译 | `src-tauri/src/chat/openai.rs` `build_openai_request` | 把 `AgentRequest` 编译成 OpenAI-compatible request。 |
| 服务边界转换 | `src-tauri/src/chat/service.rs` `run_chat` | 把 IPC `ChatRequest` 转成内部 `AgentRequest`，再调用 provider。 |
| 事件输出 | `ChatStreamEvent` | 仍是跨 IPC 的 streaming contract：delta/usage/done/error/canceled。 |

## 数据流

当前运行路径：

```text
AgentView/useChat
  -> start_chat(ChatRequest, Channel<ChatStreamEvent>)
  -> service::run_chat(ChatRequest)
  -> AgentRequest::try_from(ChatRequest)
  -> LlmStreamer::stream(AgentRequest, CancellationToken)
  -> OpenAiStreamer / MockStreamer
  -> ChatStreamEvent
  -> frontend Channel callback
```

关键边界：

- `ChatRequest` 是 UI/IPC contract，不是 provider contract。
- `AgentRequest` 是后端内部语义 contract，不跨 IPC。
- `ChatStreamEvent` 是输出 contract，保持稳定。

## IR 字段语义

### `AgentRequest`

表示一次 provider-neutral 的智能体请求：

```text
AgentRequest
  instructions: Vec<InstructionBlock>
  context: Vec<ContextBlock>
  messages: Vec<AgentMessage>
  config: GenerationConfig
  metadata: AgentMetadata
```

它不是某家供应商的请求结构。它表达 ADW 认为这次请求包含哪些语义部分。

### `InstructionBlock`

用于稳定规则和行为边界，例如：

- 不做破坏性操作
- 不虚构仓库状态
- 回答必须基于当前上下文
- 工具调用前需要用户确认

当前转换规则：

- IPC role `system` -> `InstructionBlock`
- IPC role `developer` -> `InstructionBlock`

### `ContextBlock`

用于 ADW 事实材料，例如：

- workspace summary
- selected review session
- selected turn
- selected diff
- fact chain evidence
- context pack

字段含义：

- `source`: context 来源，如 Workspace、ReviewSession、Turn、Diff、FactChain、ContextPack。
- `title`: 给模型和调试用的上下文标题。
- `text`: 事实内容。
- `priority`: 后续裁剪和排序依据。
- `visibility`: 未来区分仅给模型、仅 UI 展示、两边都可见。

注意：不要在 context 构造阶段就把它拼成普通 user message。拼接只应该发生在 provider adapter 编译阶段。

### `AgentMessage`

表示正常对话历史。当前支持：

- `User`
- `Assistant`

内部 role 使用 `AgentRole` 枚举，避免 provider adapter 继续解释自由字符串。

### `ContentBlock`

当前 provider 编译只支持：

- `Text`
- `Context`

预留但不实现：

- `ToolCall`
- `ToolResult`
- `Image`
- `File`

OpenAI-compatible adapter 现在遇到未支持 block 会返回 recoverable provider error，而不是静默丢弃。

## Provider adapter 设计

`LlmStreamer` 是 provider 抽象：

```text
capabilities() -> ProviderCapabilities
stream(AgentRequest, CancellationToken) -> BoxStream<ChatStreamEvent>
```

adapter 的职责：

1. 声明能力
2. 把 `AgentRequest` 编译成自己的 provider request
3. 把 provider streaming response 转成 `ChatStreamEvent`
4. 把 provider error 转成 `LlmError` / `ChatStreamEvent::Error`

adapter 不应该：

- 直接接收 `ChatRequest`
- 自己解释前端自由字符串 role
- 在编译时丢弃未知 content block
- 把 provider-specific 类型暴露给 service/UI

## OpenAI-compatible 当前编译规则

代码位置：`src-tauri/src/chat/openai.rs`

当前规则：

- `InstructionBlock` -> OpenAI system message
- `ContextBlock[]` -> 一个上下文 user message，放在正常 conversation messages 前
- `AgentMessage(User)` -> OpenAI user message
- `AgentMessage(Assistant)` -> OpenAI assistant message
- `ContentBlock::Text` -> 文本
- `ContentBlock::Context` -> 带标题的文本片段
- `ToolCall/ToolResult/Image/File` -> recoverable error

这样做的原因：

- 保持当前 OpenAI-compatible 文本对话能力不变
- 让 context 在内部仍是结构化语义
- 后续接 Anthropic/Gemini 时，只新增 adapter 编译规则，不改 service/UI

## Anthropic/Gemini 后续映射预期

这次没有实现 Anthropic/Gemini 网络调用，但 IR 已经避免锁死到 OpenAI。

预期映射：

| IR | OpenAI-compatible | Anthropic native | Gemini native |
|---|---|---|---|
| InstructionBlock | system message | top-level system | systemInstruction |
| ContextBlock | context user message | user content block | contents.parts |
| AgentMessage(User) | user message | user message | user content |
| AgentMessage(Assistant) | assistant message | assistant message | model content |
| ToolCall/ToolResult | 后续 adapter 支持 | 后续 adapter 支持 | 后续 adapter 支持 |

## 错误和降级

当前错误策略：

- 未知 IPC role：`AgentRequest::try_from(ChatRequest)` 返回 `LlmError::Failed`
- provider 不支持某种 role/block：adapter 返回 `LlmError::Failed`
- service 把这些错误转成 `ChatStreamEvent::Error { recoverable: true }`
- 缺少 `ADW_LLM_API_KEY`：不报错，继续选择 `MockStreamer`

这符合 ADW local-first 原则：模型供应商失败不应该破坏本地工作区能力。

## 测试对应关系

| 测试文件 | 覆盖点 |
|---|---|
| `src-tauri/src/chat/model_tests.rs` | `ChatRequest -> AgentRequest` 转换、instruction/context 区分、未知 role 错误。 |
| `src-tauri/src/chat/provider_tests.rs` | Mock stream、OpenAI env selection、OpenAI compile、unsupported content block。 |
| `src-tauri/src/chat/service_model_tests.rs` | service 转换错误通过 channel 返回 recoverable error。 |
| `src-tauri/src/chat/service_tests.rs` | streaming forwarding、cancel、provider error、persistence glue。 |

## 维护规则

后续修改 Agent 模型层时遵守这些规则：

1. **新增 provider 时**：只新增 adapter 编译，不改变 `ChatRequest` IPC。
2. **新增 ADW context 时**：先建 `ContextBlock`，不要直接拼 user prompt。
3. **新增工具调用时**：启用 `ToolCall` / `ToolResult` block，并补 provider capability/test。
4. **新增多模态时**：启用 `Image` / `File` block，并在 provider adapter 显式支持或显式报错。
5. **跨 IPC 变更时**：同时更新 Rust `types.rs`、TypeScript `contracts.ts` 和 `.trellis/spec/shared/contracts.md`。
6. **provider-specific 细节**：只能留在 adapter 文件中，不能泄漏到 service/UI。

## 当前限制

- UI 还没有历史会话恢复。
- `ContextBlock` 还没有接入真实 ADW 上下文组装。
- Anthropic/Gemini 只是设计映射，尚无 native adapter。
- tool calling 和多模态只是类型扩展点，尚未实现。

这些限制是刻意保留的范围边界，当前任务只先把模型层地基立住。
