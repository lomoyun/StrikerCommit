# Research: Tauri 2 + Rust 自建 LLM 流式 harness 架构

- **Query**: Tauri 2 流式输出到前端 (Channel vs emit/listen)、Rust LLM SDK 选型、API key 安全存储、自建 agent harness 最小骨架、Tauri+tokio async 注意事项
- **Scope**: external (官方文档 + crate docs) + internal (ADW 现状摸底)
- **Date**: 2026-06-26
- **Active task**: `.trellis/tasks/06-26-brainstorm-agent-interaction-region-and-self-built-harness`

---

## Findings

### ADW 现状摸底(internal,作为约束基线)

| 文件 | 现状 | 对 harness 的约束 |
|---|---|---|
| `src-tauri/Cargo.toml` | 依赖只有 `tauri 2` / `serde` / `serde_json` / `rusqlite` / `tauri-plugin-dialog`。**无 `tokio` / `reqwest` / 任何 async runtime / 任何 HTTP / 任何 LLM SDK** | 接真实 LLM 必须**新增** `tokio` + `reqwest`(或 `async-openai`)依赖。这是首个引入 async runtime 的模块,需评估对现有同步命令的影响 |
| `src-tauri/src/lib.rs:21-48` | `generate_handler!` 注册 ~25 个命令,**全部同步** `#[tauri::command]` | 流式命令需改为 `async fn` + `Channel<T>` 参数,Tauri 2 原生支持,不影响现有同步命令 |
| `src-tauri/src/commands/summary.rs:5-8` | `#[tauri::command] pub fn generate_summary(input) -> Result<SummaryResult, AppError>` — 一次性返回 | harness 流式命令是**新命令**,不改这个;`SummaryResult.mode = "ai"\|"rules"` 的 degrade 模式必须保留 |
| `src-tauri/src/summary/provider.rs` / `commit/provider.rs` | `EnvironmentSummaryProvider` 只读 `ADW_SUMMARY_PROVIDER=mock-*` 环境变量,trait 是**同步** `fn summarize(&self, ...) -> Result<...>` | harness 的 LLM provider trait 应该是 `async fn stream(&self, ...) -> impl Stream<...>`,与现有同步 trait **并存**(不替换),mock 路径对齐 `mock-success`/`mock-fail`/`mock-timeout` 命名 |
| Grep `emit\(|\.listen|Channel|async fn|tokio::|reqwest` over `src-tauri/src/` | **零命中** | 当前无任何流式/事件基建,需从零搭 |
| `src/lib/tauri/invoke.ts`(据 CLAUDE.md) | 浏览器预览无 `__TAURI_INTERNALS__` 时抛 `"Tauri runtime is unavailable in browser preview"` | harness 在浏览器预览下需有 demo/mock 降级,与 `App.tsx` fallback 到 `demoV2Data` 一致 |

**Spec 约束回顾**(`.trellis/spec/`):本地优先、AI 是增强非唯一路径、无破坏性操作无确认、跨平台路径、`SummaryResult.mode` 双模式。harness 必须继承:**有 mock 路径、可降级、不阻塞主线程、流式可取消**。

---

### 问题 1: Tauri 2 流式输出到前端 — `Channel<T>` vs `emit`/`listen`

**结论:`tauri::ipc::Channel<T>` 是官方推荐方式,LLM token 流应选 Channel。**

**官方原文(Tauri 2 calling-rust 文档,https://v2.tauri.app/develop/calling-rust/):**
> "The Tauri channel is the **recommended mechanism for streaming data such as streamed HTTP responses to the frontend**."

同一页对 event system 的说明:
> "events [can arrive] **out of order**. For ordered, high-throughput data delivery, consider using Channels instead of the event system."

**Channel 语义(`tauri::ipc::Channel<TSend>`,docs.rs tauri 2.11.3):**
- `pub struct Channel<TSend = InvokeResponseBody>` — 泛型,`TSend: IpcResponse`。
- `pub fn send(&self, data: TSend) -> Result<()>` — 每次发一条有序消息到前端回调。
- `impl Clone for Channel<TSend>` + `impl Send/Sync`(当 `TSend: Send/Sync`)— **可克隆进 tokio task**,这是流式循环的关键。
- `pub fn id(&self) -> u32` — 通道标识。
- 作为 `#[tauri::command]` 的参数注入:`async fn stream(..., on_event: Channel<StreamEvent>)`,Tauri 自动从前端 invoke 的 callback 接管。
- 前端侧:`invoke('stream', { onEvent: (e) => ... })` 绑定回调,无需 `listen`/unlisten 生命周期管理。

**官方示例(Tauri 2 文档,文件分块读取流式推送):**
```rust
use tokio::io::AsyncReadExt;
#[tauri::command]
async fn load_image(path: std::path::PathBuf, reader: tauri::ipc::Channel<&[u8]>) {
    let mut file = tokio::fs::File::open(path).await.unwrap();
    let mut chunk = vec![0; 4096];
    loop {
        let len = file.read(&mut chunk).await.unwrap();
        if len == 0 { break; }
        reader.send(&chunk).unwrap();
    }
}
```

**两者对比:**

| 维度 | `Channel<T>` | `emit`/`listen` event |
|---|---|---|
| 顺序保证 | 有序(每条 `send` 按调用顺序到达) | **无序**(官方明示) |
| 吞吐 | 高吞吐,官方推荐 streaming | 低,适合偶发通知 |
| 生命周期 | 命令参数注入,命令结束即回收;前端回调绑定,无 leak | 需手动 `listen`+`unlisten`,组件卸载要清理否则内存泄漏/重复 handler |
| 类型安全 | `Channel<T>` 泛型,`T: IpcResponse` 强类型 | `emit(event, payload)` payload 是 `serde_json::Value`,弱类型 |
| 背压 | 单通道单回调,无多订阅广播开销 | 广播给所有 listener,无背压 |
| 取消 | 命令返回/取消 → channel drop → 前端回调停 | 需配合 generation token + 手动 unlisten |
| ADW 现状 | 零使用,需新建 | 仅 `projectDrop` 用过(据 PRD 摸底) |

**对 LLM token 流的判定:** token 流是**有序、高频、单订阅、需强类型 `StreamEvent` 枚举**(Delta/Done/Error/Usage)、需可取消 → **Channel 完胜**。event 系统的无序性会导致 token 乱序,且每 token 一次 `emit` 的广播开销大。

**推荐事件枚举(MVP):**
```rust
#[derive(Serialize, Clone)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum ChatStreamEvent {
    Delta { text: String },          // 增量 token
    Usage { input_tokens: u32, output_tokens: u32 }, // 可选,流末
    Done { full_text: String },      // 累计完成
    Error { code: String, message: String },
}
```
(跨 IPC 边界 `camelCase` + `tag = "kind"`,对齐 ADW `AppError` 序列化约定。)

---

### 问题 2: Rust LLM SDK 选型 + API key 安全存储

#### 2a. SDK 选型

**结论:MVP 用 `reqwest` + `eventsource-stream` 裸调 SSE;中期可切 `async-openai` 做 OpenAI 兼容层。Anthropic 无官方 Rust SDK。**

**Anthropic 官方 SDK 语言(https://docs.anthropic.com/en/api/client-sdks):** Python、TypeScript、C#、Go、Java、PHP、Ruby — **Rust 不在列**。社区有 `anthropic-sdk` 等非官方 crate,但非 Anthropic 维护,稳定性/合规性需自评。

**三个选项对比(桌面 local-first 场景):**

| 选项 | 类型 | 流式 API | 依赖 | 适配判定 |
|---|---|---|---|---|
| `async-openai` (docs.rs, 64bit/async-openai) | OpenAI 官方风格第三方 crate | `Chat::create_stream(req) -> Stream<CreateChatCompletionStreamResponse>`(已确认方法存在,docs.rs `async_openai::struct::Chat` 列出 `pub async fn create` / `create_byot` / `create_stream` / `create_stream_byot`) | `reqwest 0.13` + `tokio` + `eventsource-stream` + `secrecy` 等 | OpenAI/兼容端点(DeepSeek/本地 vLLM/Ollama OpenAI 接口)开箱即用;**锁死在 OpenAI schema**,接 Claude 原生 API 不行 |
| `reqwest` + `eventsource-stream` 裸调 | 自建 SSE 客户端 | `Response::bytes_stream() -> impl Stream<Item=Result<Bytes>>`(docs.rs reqwest 0.13.4 确认,crate feature `stream`),手动解析 `event:`/`data:` 行 | `reqwest`+`tokio`+`eventsource-stream`+`futures` | **最灵活**:同一套代码可调 OpenAI/Claude/任意 SSE 端点,只换 URL+headers+body schema。ADW 已有 mock provider 模式,自建层与现有 trait 风格一致 |
| 社区 `anthropic-sdk` crate | 非官方 Anthropic 封装 | 视 crate 而定 | 各异 | 非官方、维护节奏不可控、与"本地优先、可降级"约束的长期风险高 |

**判定理由(映射 ADW 约束):**
- **本地优先 + 可降级**:harness 必须能 mock,裸 `reqwest` 层最薄,套一个 `trait LlmStreamer { async fn stream(...) -> Stream<ChatStreamEvent> }` 即可,mock 实现直接 yield 固定 delta。
- **不锁 provider**:PRD 未定 provider 选谁(Claude/OpenAI/本地)。裸 SSE 层让 provider 成为运行时配置(`ADW_LLM_PROVIDER` + base_url + model),与现有 `ADW_SUMMARY_PROVIDER` env 模式同构。
- **Anthropic 无官方 Rust SDK** 是硬约束,选 `async-openai` 会把 Claude 原生 API 排除在外(除非走 OpenAI 兼容层,但 Claude 的 tool-use/system-prompt 结构与 OpenAI 有差异)。
- **中期**:若确定只用 OpenAI 兼容端点,`async-openai::Chat::create_stream` 能省掉 SSE 解析代码,可后接。

**最小依赖增量(Cargo.toml):**
```toml
tokio = { version = "1", features = ["rt-multi-thread", "macros", "sync", "io-util"] }
reqwest = { version = "0.12", features = ["json", "stream", "rustls-tls"], default-features = false }
eventsource-stream = "0.2"
futures = "0.3"
```
(用 `rustls-tls` 避免 Windows 上 native-tls/OpenSSL 链接问题,契合跨平台约束。)

#### 2b. API key 安全存储

**结论:MVP 用环境变量(对齐现有 `ADW_*_PROVIDER` 模式);正式版用 `tauri-plugin-store` + 应用层加密,或 `keyring` 调系统凭据库。不要明文落 SQLite。**

**三个选项(均经官方文档验证):**

| 选项 | 来源 | 性质 | 适配 |
|---|---|---|---|
| 环境变量 `ADW_LLM_API_KEY` | 现有 `ADW_SUMMARY_PROVIDER`/`ADW_COMMIT_PROVIDER` 已用 | 最简,本地优先,不入库 | **MVP 首选**,零新依赖,与 mock provider env 模式一致 |
| `tauri-plugin-store` | https://v2.tauri.app/plugin/store/ — "persistent key-value store",非加密 | 持久 KV,明文 JSON 文件 | 适合存非密配置;**存 key 需自行加密** |
| `tauri-plugin-stronghold` | https://v2.tauri.app/plugin/stronghold/ — "Store secrets and keys using the IOTA Stronghold secret management engine",Argon2 密码哈希 | 加密保险库,专为密钥设计 | 最安全,但需用户密码解锁,UX 重;local-first 桌面过重 |
| `keyring` crate (4.1.2) | docs.rs/keyring — "platform-independent setting and reading of passwords/secrets on macOS, Windows, and *nix",后端 `windows-native`/`apple-native`/`linux-keyutils`/`dbus-secret-service` | 调系统凭据库(Keychain/Credential Manager/KWallet) | 跨平台、零 UX(系统级),但 Linux 后端依赖 DBus/secret-service,跨发行版一致性需测 |

**判定:** MVP 走环境变量(零依赖、对齐现有模式)。正式版二选一:
- 想要"系统级、用户无感"→ `keyring`(Windows Credential Manager / macOS Keychain / Linux secret-service)。
- 想要"应用自管、跨平台一致"→ `tauri-plugin-store` + 应用层加密(AES-GCM,key 派生自机器标识或用户启动密码)。`stronghold` 对 MVP 过重。

**与现有 SQLite 的关系:** ADW 的 `rusqlite` 存的是 session/task/review 数据,**不要把 API key 落 SQLite**——明文风险 + 备份泄漏。

---

### 问题 3: 自建 agent harness 最小骨架(不用 LangChain 类框架)

**结论:四个最小组件 + 一个 trait。Rust 等价思路来自 Mastra / Vercel AI SDK / Claude Agent SDK 的"协议层 + 状态 + 流式累加 + 取消"四件事,但不引入它们。**

**业界参考(概念映射,不引入依赖):**

| 业界框架 | 它做什么 | Rust 等价最小实现 |
|---|---|---|
| Vercel AI SDK (`streamText`) | `streamText` → async iterable of `text-delta`,内部累加 full text,返回 `fullStream` | `impl Stream<ChatStreamEvent>` + 累加器 closure |
| Mastra (TS agent) | Agent = `model` + `instructions` + `tools` + `memory`(消息历史) | `struct AgentConfig { system_prompt, model, max_turns }` + `Vec<Message>` 状态 |
| Claude Agent SDK | tool-use loop:模型输出 tool_call → 执行 → 回喂 → 继续,带 generation token 取消 | `loop { stream → parse → if tool_call { exec; push tool_result } else break }` + `CancellationToken` |

**最小骨架(四组件):**

```
1. 协议层 (LlmStreamer trait)
   trait LlmStreamer: Send + Sync {
       async fn stream(&self, req: ChatRequest) 
           -> Result<BoxStream<'static, ChatStreamEvent>, LlmError>;
   }
   // 实现: MockStreamer (对齐 mock-success), OpenAiSseStreamer, AnthropicSseStreamer

2. 对话状态 (Conversation)
   struct Conversation { messages: Vec<Message>, max_history: usize }
   impl Conversation {
       fn push_user(&mut self, text: &str);
       fn push_assistant(&mut self, full_text: &str);  // 流式累加完成后
       fn snapshot(&self) -> Vec<Message>;              // 截断到 max_history
   }
   // Message { role: user|assistant|system, content: String }

3. 流式累加器 (stream_accumulate)
   // 输入: BoxStream<ChatStreamEvent>
   // 输出: (Stream<ChatStreamEvent> 副本给前端 Channel, full_text: String 给状态)
   // 用 tokio::sync::mpsc 或 futures::stream::unfold,边 yield 给 Channel 边累加

4. 取消 (GenerationToken)
   struct GenerationToken { cancel: tokio_util::sync::CancellationToken }
   // 前端"停止"按钮 → invoke('cancel_chat', { id }) → 触发 cancel
   // stream 循环 select! { _ = cancel.cancelled() => break, e = stream.next() => ... }
```

**MVP 范围(对齐 PRD 已定决策"先纯对话骨架,不接 ADW 能力"):**
- 只做 1+2+3+4 的**对话骨架**,无 tool 循环(tool_call 解析留下一轮)。
- `MockStreamer` 先行:yield 几个固定 delta → Done,验证 Channel 流式 + 累加 + 取消三件事。
- 真实 LLM provider 后接(问题 2 的 `reqwest`+SSE)。
- 对话状态 `Conversation` 持久化到现有 SQLite(新表 `chat_sessions`/`chat_messages`),复用 `storage/` 层模式,不引入新存储。

**与 ADW 现有 provider 模式的关系:** 不替换 `SummaryProvider`/`CommitProvider`(它们是同步、一次性、有 rules 降级)。harness 的 `LlmStreamer` 是**新增 async trait**,并存。后续若让 agent 调用 summary/commit 能力,是在 tool 层调 `summary::service::generate_summary`,不是改 trait。

---

### 问题 4: Tauri 2 + tokio async 在 `#[tauri::command]` 里的注意事项

**结论:`async fn` 命令在独立 tokio task 跑,不阻塞 main thread;长任务必须传 `CancellationToken` + `Channel`;不要在命令里 `.await` 死循环而不响应取消。**

**关键点(综合 Tauri 2 文档 + tokio 模型):**

1. **`async fn` 命令不阻塞 main thread。** Tauri 2 的 `#[tauri::command] async fn` 在 Tauri 的 async runtime(Tauri 2 默认用 `tokio`)上调度,主线程(UI/事件循环)不被阻塞。ADW 现有同步命令是阻塞式的(在 IPC 线程跑),新流式命令必须用 `async fn`。

2. **长任务必须可取消。** LLM 流式可能跑几十秒,前端必须能"停止"。模式:
   - 命令注入 `Channel<ChatStreamEvent>` + 一个 `generation_id: String`。
   - 维护一个 `AppHandle` 里的 `HashMap<generation_id, CancellationToken>`(用 `tauri::State<Mutex<HashMap<...>>>`)。
   - 前端"停止" → `invoke('cancel_chat', { generationId })` → 取出 token `.cancel()`。
   - 流式循环用 `tokio::select! { _ = token.cancelled() => break, ev = stream.next() => ... }`。
   - 命令返回时清理 map 条目(防泄漏)。

3. **`Channel::send` 是同步非阻塞调用。** `Channel::send` 返回 `Result<()>`,内部是 IPC 消息投递,不会 `.await`。可在 async 循环里直接调,无需 spawn。但**高频 send(每 token)要注意前端批处理**——前端可用 `requestAnimationFrame` 合并渲染,避免每 token 一次 React re-render。

4. **不要在命令里 spawn unbounded task 后立即返回。** 若 spawn 后台 task,命令返回则 Channel 可能被 drop,流式中断。正确做法:命令本身 `async fn` 一直 `.await` 到流结束/取消,让 Channel 生命周期与命令绑定;或 spawn 时 `clone()` Channel 进 task,命令返回(task 继续跑,Channel 在 task 里活着)——**前者更简单,MVP 推荐**。

5. **`tokio::select!` 响应取消优于 `timeout`。** 用 `select!` 监听 `CancellationToken`,不要用固定 `timeout` 截断(会误杀慢速合法流)。`ProviderError::Timeout` 已有,但 harness 的取消是用户主动,不是超时——映射为新的 `ChatStreamEvent::Error { code: "cancelled" }` 或单独的 `Canceled` 事件。

6. **runtime 不能自行 `#[tokio::main]`。** Tauri 已带 runtime,新代码用 `tauri::async_runtime` 或直接 `async fn` 命令,不要再起 `#[tokio::main]`。`tokio::spawn` 在 Tauri 2 里可用(Tauri 用 tokio runtime),但优先 `tauri::async_runtime::spawn`。

7. **错误跨 IPC。** 流式中的错误不能走 `Result<T, AppError>` 命令返回(命令返回时流已结束)。错误通过 `Channel::send(ChatStreamEvent::Error{...})` 推送,命令本身返回 `Ok(())` 或最终 `Result<(), AppError>`(仅表示"流式会话是否成功建立/取消")。对齐 ADW `AppError { code, message, recoverable }` 结构。

**对 ADW 的具体落点:**
- 新文件 `src-tauri/src/chat/mod.rs` + `provider.rs`(async `LlmStreamer` trait + Mock/真实实现)+ `service.rs`(对话状态 + 流式累加 + 取消)+ `commands.rs`(或 `commands/chat.rs`)。
- `lib.rs` `generate_handler!` 加 `chat::commands::start_chat`、`chat::commands::cancel_chat`。
- `Cargo.toml` 加 `tokio`/`reqwest`/`eventsource-stream`/`futures`/`tokio-util`(CancellationToken)。
- 前端 `src/lib/tauri/` 加 `chat.ts` typed wrapper(`invoke('start_chat', { onEvent })`),`useChat` hook 管流式状态 + 取消。
- spec:`.trellis/spec/shared/contracts.md` 加 `ChatStreamEvent` / `ChatRequest` / `Message` 模型;`.trellis/spec/backend/` 加 chat 模块说明。

---

## 外部参考(已验证可访问)

- **Tauri 2 calling-rust(含 Channels 节)** — https://v2.tauri.app/develop/calling-rust/ — 官方原文"channel is the recommended mechanism for streaming data",含文件分块流式示例。HTTP 200。
- **docs.rs `tauri::ipc::Channel`** — https://docs.rs/tauri/latest/tauri/ipc/struct.Channel.html — `Channel<TSend>` 结构、`send`/`id`/`new`、`Clone`+`Send`+`Sync` trait impl。HTTP 200。
- **docs.rs `reqwest::Response::bytes_stream`** — https://docs.rs/reqwest/latest/reqwest/struct.Response.html#method.bytes_stream — `bytes_stream() -> impl Stream<Item=Result<Bytes>>`,crate feature `stream`。HTTP 200。
- **docs.rs `async_openai::Chat`** — https://docs.rs/async-openai/latest/async_openai/struct.Chat.html — 确认 `pub async fn create` / `create_byot` / `create_stream` / `create_stream_byot`。HTTP 200。
- **Tauri Store 插件** — https://v2.tauri.app/plugin/store/ — "persistent key-value store",非加密。HTTP 200。
- **Tauri Stronghold 插件** — https://v2.tauri.app/plugin/stronghold/ — "Store secrets and keys using the IOTA Stronghold secret management engine",Argon2。HTTP 200。
- **docs.rs `keyring` 4.1.2** — https://docs.rs/keyring/latest/keyring/ — "platform-independent setting and reading of passwords/secrets on macOS, Windows, and *nix",后端 `windows-native`/`apple-native`/`linux-keyutils`/`dbus-secret-service`。HTTP 200。
- **Anthropic 官方 SDK 语言清单** — https://docs.anthropic.com/en/api/client-sdks — Python/TypeScript/C#/Go/Java/PHP/Ruby,**无 Rust**。HTTP 200。

---

## Caveats / Not Found

- **Anthropic Messages streaming SSE 事件格式**(`message_start`/`content_block_delta`/`message_delta`/`message_stop`):尝试 fetch `https://docs.anthropic.com/en/api/messages-streaming` 时 TLS 握手失败(schannel),未取到一手文档。该格式是公开稳定的 SSE 协议,实现时可从 Anthropic 官方 docs 复核;`reqwest`+`eventsource-stream` 解析 `event:`/`data:` 行即可,无需特殊 SDK。
- **async-openai 流式示例完整源码**:GitHub `64bit/async-openai` examples 目录的 streaming 示例路径未在 tree 探测中确认(`api.github.com` 调用一度被分类器临时不可用打断)。但 `Chat::create_stream` 方法签名已从 docs.rs 确认存在,用法可参考 crate README/examples。
- **"三区域外"位置(第四视图/侧栏/底部面板)**:属于产品决策,非研究范畴,PRD Open Questions 已列出,待 Q&A 收敛。本研究只覆盖技术起点。
- **token 计费/usage 解析**:OpenAI 与 Anthropic 的流末 usage 事件结构不同,具体字段实现时复核官方 schema,本研究未深入字段级对比。
- **Tauri 2 默认 runtime 是否就是 tokio**:Tauri 2 文档未在一手抓取页明示"默认 tokio",但社区共识与 `tauri::async_runtime` API 表明是 tokio。若要 100% 确定,需查 `tauri::async_runtime` 模块文档。
