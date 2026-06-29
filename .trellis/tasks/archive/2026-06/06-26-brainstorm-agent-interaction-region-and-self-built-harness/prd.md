# brainstorm: agent interaction region + self-built harness

## Goal

在 ADW 当前三个视图(Overview/Session/Changes)之外,新增一个 AI 交互区域,做一个通用 agent,支持对话、操作等过程。用户想从头自己搭建 harness(不用现成 agent 框架)。本 brainstorm 确定:agent 在产品里的职责、harness 的技术起点、MVP 范围。

## What I already know

### 用户意图
- 新增"AI 交互区域"(三视图之外)。
- 通用 agent:支持对话 + 操作。
- 从头自己搭 harness(不用现成框架)。
- 问"从什么地方开始"。

### 现状摸底(已查)
- **现有 AI provider 是一次性请求-响应**:`SummaryProvider::summarize` / `CommitProvider::generate` 返回完整结果,无流式、无多轮、无工具调用循环。`EnvironmentSummaryProvider` 只认 `ADW_SUMMARY_PROVIDER=mock-*` 环境变量,无真实 LLM 调用。
- **三视图布局**:`V2Workbench` 用 `activeView` 互斥切换 Overview/Session/Changes(main 区一次一个视图)。"三区域外"可能是:第四视图 / 常驻侧栏 / 底部面板——待定。
- **无 HTTP/async/stream 依赖**:Cargo.toml 只有 tauri/serde/rusqlite/dialog。要接真实 LLM 需引入 `reqwest`+`tokio` 或 Tauri `ipc::Channel`。
- **Tauri event 零使用**:当前 `emit`/`listen` 仅 projectDrop 用,流式推送需新建机制。
- **现有 IPC 模式**:commands 是同步 `#[tauri::command]` 返回 `Result<T, AppError>`,无流式返回。
- **spec 约束**:本地优先、AI 是增强非唯一路径、无破坏性操作无确认、跨平台路径。

## Assumptions (temporary)

- "harness" = LLM 调用 + 工具调用循环 + 对话状态管理(不是前端 chat UI)。
- agent 操作 = 调用 ADW 现有能力(读 git status、读 session、生成 summary/commit 建议),非任意 shell。
- 对话需流式输出(LLM token 流)。
- MVP 可能先 mock provider(对齐现有 mock 模式),真实 LLM 后接。

## Open Questions

* ~~[Blocking] agent 职责~~ → **先纯对话骨架,不接 ADW 能力**(已定)。
* ~~harness 起点~~ → **SDK/裸 SSE 调 LLM + 自写 harness**(已定;研究细化见下)。
* ~~LLM provider~~ → **async-openai crate**(OpenAI 兼容端点:OpenAI/DeepSeek/vLLM/Ollama)(已定)
* ~~"三区域外"位置~~ → **第四视图**(nav 加 "Agent",与三视图互斥切换,占满 main)(已定)
* ~~对话历史持久化~~ → **落 SQLite 新表**(chat_sessions/chat_messages,复用 storage 层)(已定)
* ~~MVP 边界~~ → 失败边界+取消+预览降级 + Mock 先行 + 历史 SQLite;工具循环后续(已定)

## Decisions

* **agent 职责(MVP)**:纯对话骨架,不接 ADW 现有能力。验证 harness 三件事:LLM 协议层、流式输出、对话状态管理。工具循环、操作能力留后续。
* **harness 起点**:自写 harness(对话状态+流式累加+取消),LLM 调用用 async-openai crate。
* **LLM provider**:async-openai,接 OpenAI 兼容端点。**偏离研究推荐的裸 SSE**——研究建议裸 SSE 以保 provider 灵活性(含 Cluade 原生),但用户选 async-openai 省 SSE 解析代码。后果:锁 OpenAI schema,Cluade 原生 API 不支持(除非走兼容层)。可接受,因 OpenAI 兼容生态含本地 Ollama,符合本地优先。MockStreamer 仍先行验证管道。
* **交互区位置**:第四视图,nav 加 "Agent",与 Overview/Session/Changes 互斥,占满 main 区。代价:MVP 阶段不能边审查边对话(可接受,纯对话骨架不需并列)。
* **持久化**:对话历史落 SQLite 新表(chat_sessions/chat_messages),复用 `storage/` 层模式。重启不丢。
* **MVP 边界**:含失败边界(key 缺失/网络断/流式中断→Error 事件)、停止按钮(CancellationToken)、浏览器预览降级(demo/mock);MockStreamer 先行验证管道,async-openai 后接;工具循环(agent 调 ADW 能力)后续,不含。

## Requirements

### 后端(Rust,`src-tauri/src/chat/`)
* 新模块 `chat/`:`mod.rs` + `provider.rs`(async `LlmStreamer` trait + `MockStreamer` + `OpenAiStreamer`) + `service.rs`(对话状态 + 流式累加 + CancellationToken) + `commands.rs`(`start_chat`/`cancel_chat`)。
* `LlmStreamer` async trait:`async fn stream(req) -> BoxStream<ChatStreamEvent>`;与现有同步 `SummaryProvider`/`CommitProvider` 并存,不替换。
* `ChatStreamEvent` 枚举(camelCase + tag=kind):Delta/Usage/Done/Error/Canceled。
* 流式命令用 `tauri::ipc::Channel<ChatStreamEvent>`;`cancel_chat` 用 `tauri::State<Mutex<HashMap<gen_id, CancellationToken>>>` + `tokio::select!`。
* Cargo.toml 新增:tokio/async-openai/futures/tokio-util(CancellationToken)。用 rustls-tls。
* API key:MVP 环境变量 `ADW_LLM_API_KEY`(对齐现有 `ADW_*_PROVIDER`);无 key → 自动走 MockStreamer。
* 对话历史:SQLite 新表 `chat_sessions`/`chat_messages`,复用 `storage/` 层(新 `chat_store.rs`)。
* 失败边界:key 缺失/网络断/流式中断 → `ChatStreamEvent::Error`(对齐 `AppError { code, message, recoverable }`)。

### 前端(React/TS)
* `src/lib/tauri/chat.ts`:typed wrapper,`invoke('start_chat', { onEvent })` 绑定 Channel 回调。
* `src/features/agent/useChat.ts`:hook 管流式状态(消息列表/streaming 文本/loading/error)+ 取消。
* `src/features/agent/AgentView.tsx`:第四视图组件,占满 main 区,对话 UI(消息流 + 输入框 + 停止按钮)。
* `V2Workbench` nav 加 "Agent" 项(`WorkspaceView` 类型加 `"agent"`),`activeView === "agent"` 渲染 `AgentView`。
* 浏览器预览降级:无 `__TAURI_INTERNALS__` → 用 demo 对话(mock 流式),对齐 `App.tsx` fallback。
* i18n:`v2CopyZh/En.ts` 加 `agent.*` 命名空间(遵循 glossary:Agent→智能体 B 档?或保留 Agent A 档——待 glossary 决策)。

### Spec
* `.trellis/spec/shared/contracts.md` 加 `ChatStreamEvent`/`ChatRequest`/`Message`/`ChatSession` 模型。
* `.trellis/spec/backend/` 加 chat 模块说明(本地优先、可降级、可取消)。

## Acceptance Criteria

* [ ] `cargo test` 含 MockStreamer 流式 + 取消 + 历史持久化测试,全绿
* [ ] `npm run typecheck/lint/build` 全绿
* [ ] nav 有 "Agent" 第四视图,占满 main,对话 UI 可用
* [ ] MockStreamer 流式输出 delta → done,前端实时渲染
* [ ] "停止"按钮取消流式,后端 CancellationToken 触发
* [ ] API key 缺失自动走 mock,无报错;key 存在走 async-openai
* [ ] 对话历史落 SQLite,重启可恢复
* [ ] 浏览器预览(`npm run dev`)有 demo 降级,不崩
* [ ] 失败边界:key 错/网络断/流式中断 → Error 事件,UI 可恢复

## Implementation Plan (small PRs)

* **PR1 — 后端 harness 骨架(Mock)**:`chat/` 模块 + `LlmStreamer` trait + `MockStreamer` + `ChatStreamEvent` + `commands`(start_chat/cancel_chat)+ Channel 流式 + CancellationToken。Cargo 加依赖。cargo test Mock 流式+取消。不含真实 LLM、不含前端、不含 SQLite。
* **PR2 — 前端第四视图 + useChat**:`chat.ts` wrapper + `useChat` hook + `AgentView` + nav 加 Agent 项 + 浏览器预览降级。接 PR1 的 mock,端到端流式跑通。
* **PR3 — 对话历史持久化**:SQLite `chat_sessions`/`chat_messages` + `chat_store.rs` + service 集成。重启恢复。
* **PR4 — 真实 LLM(async-openai)**:`OpenAiStreamer` + `ADW_LLM_API_KEY` env + 无 key 降级 mock + 失败边界。spec contracts 更新。

## Out of Scope (explicit)

* 工具循环(agent 调 ADW 现有能力:读 git/session/生成 summary/commit)——后续任务。
* agent 自主操作(写文件/跑命令/提交)——后续,需安全边界+确认流。
* 多 provider 运行时切换 UI——MVP env 配置即可。
* Cluade 原生 API(选了 async-openai,锁 OpenAI schema)。
* 对话上下文压缩/长历史截断策略——MVP 仅 max_history 截断。
* streaming tool_call 解析——后续随工具循环。

## Technical Notes

* 研究:`research/tauri-llm-streaming-harness.md`(Channel vs emit、SDK 选型、key 存储、harness 骨架、tokio 注意事项)。
* 现有 provider 模式:`src-tauri/src/{summary,commit}/provider.rs`(同步 trait + EnvironmentProvider + mock)。
* 现有三视图:`V2Workbench.tsx` activeView 互斥切换。
* IPC:`commands/*.rs` 同步,流式需新 async 命令;`lib.rs` generate_handler 加 chat 命令。
* 无 HTTP/async 依赖,首个引入 tokio/async-openai 模块,需 cargo test 全绿确认不影响现有同步命令。
* spec 约束:本地优先、AI 增强、无破坏性操作、跨平台、`SummaryResult.mode` 双模式(不破坏)。
* glossary:Agent 术语档(A 保留英文 / B 智能体)待定,影响 `agent.*` i18n key。

## Research References

* [`research/tauri-llm-streaming-harness.md`](research/tauri-llm-streaming-harness.md) — Tauri 2 流式用 `ipc::Channel<T>`(官方推荐,有序强类型);LLM 用 `reqwest`+`eventsource-stream` 裸 SSE(Anthropic 无官方 Rust SDK、不锁 provider、对齐 mock 模式);API key MVP 走环境变量;harness 四组件(LlmStreamer trait + Conversation 状态 + 流式累加 + CancellationToken);async 命令不阻塞但需 generation token + select! 取消。

## Research Notes(关键技术约束)

- **首个引入 async runtime 的模块**:Cargo.toml 现无 tokio/reqwest,需新增(tokio/reqwest/eventsource-stream/futures/tokio-util)。用 rustls-tls 避免 Windows OpenSSL 链接。
- **Anthropic 无官方 Rust SDK**:选 Claude 只能裸 SSE;选 OpenAI 兼容端点可用 async-openai。裸 SSE 层让 provider 成为运行时配置(对齐 `ADW_*_PROVIDER` env 模式)。
- **不替换现有 provider**:`LlmStreamer` 是新增 async trait,与同步 `SummaryProvider`/`CommitProvider` 并存。
- **流式 Channel 不阻塞主线程**:`async fn` 命令在 tokio runtime 跑,但需 `CancellationToken` + `select!` 响应"停止"。
- **MVP 落点**:`src-tauri/src/chat/{mod,provider,service,commands}.rs` + 前端 `src/lib/tauri/chat.ts` + `useChat` hook。

## Requirements (evolving)

*(待 Q&A 收敛)*

## Acceptance Criteria (evolving)

* [ ] *(待定)*

## Definition of Done

* harness 设计文档 + 起点代码骨架
* 不破坏现有 ADW 工作流
* 本地优先 + mock 路径
* typecheck/lint/build/cargo test 全绿

## Out of Scope (explicit)

* *(待定)*

## Technical Notes

* 现有 provider:`src-tauri/src/{summary,commit}/provider.rs`(trait + EnvironmentProvider + mock)。
* 现有三视图:`V2Workbench.tsx` activeView 切换。
* IPC:`commands/*.rs` 同步,无流式;`lib.rs` generate_handler。
* 无 HTTP/async 依赖,需引入。
* spec:本地优先、AI 增强、无破坏性操作、跨平台。
