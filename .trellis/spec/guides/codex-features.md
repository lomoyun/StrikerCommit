# Codex 特性架构

> **Purpose**: 沉淀 Codex 时期构建的两个核心特性的架构与边界，供后续任务（含 Pi session）通过 `implement.jsonl` / `check.jsonl` 引用。本文与 `.trellis/spec/shared/contracts.md` 的 Codex 相关契约段保持一致，不引入新字段。

---

## 涉及特性

| 特性 | 任务来源 | 入口文件 | 契约段 |
| --- | --- | --- | --- |
| Codex Session Adapter | `06-11-codex-session-adapter-mvp` | `src-tauri/src/codex_sessions.rs`, `src-tauri/src/codex_session_files.rs` | `contracts.md` → Codex Session Adapter Contract |
| Codex Turn Event Parser | `06-22-06-22-codex-turn-event-parser` | `src-tauri/src/codex_turns.rs` | `contracts.md` → Manual Review Session Contract §3.1（Progressive Loading Tiers）+ TurnEvent 系列模型 |

两个特性都只读消费本机 Codex 运行时产物，不写回 Codex 配置或 session 文件。

---

## 1. Codex Session Adapter

### 1.1 定位

把本机 Codex 开发会话接入 Dashboard 的 Review Session 模型。用户在 Codex 里完成开发后，Dashboard 主动发现该项目对应的 Codex session，捕获当前 Git snapshot，生成一个复用既有 Review Workspace 渲染链路的 Activity。产品说明见 `docs/codex-session-adapter.md`。

### 1.2 扫描路径与只读边界

- 扫描目录：`%USERPROFILE%\.codex\sessions\**\*.jsonl`（`USERPROFILE` 缺失时回退 `HOME`），由 `codex_sessions_dir()` 解析。
- 文件收集：`visit_session_files()` 递归收集 `.jsonl`，按修改时间倒序排序后截断到 `MAX_SESSION_FILES`。
- **只读**：整个适配器不写回任何 Codex 文件、不修改 Codex 配置。
- **凭证隔离**：只解析 session metadata（id、cwd、workspace_roots、时间、originator、model provider、cli version、turn count）。**不读取** `auth.json`、provider credentials 或完整 transcript 原文。这与 `contracts.md` Codex Session Adapter Contract §1 / §3 的红线一致："The adapter must not read or return Codex `auth.json`, provider credentials, or full transcript content in the MVP."

### 1.3 仓库匹配

`matches_repository(draft, target)` 负责把扫描到的 session 归属到当前选中的 repository：

- `cwd` 匹配：归一化后等于 `target`，或以 `target/` 为前缀（即子目录内的 session 也算归属当前仓库）。
- `workspace_roots` 匹配：任一 root 归一化后**精确等于** `target`。
- 路径归一化由 `normalize_path` 统一处理，跨平台斜杠/大小写差异在此吸收。

匹配规则对应 `contracts.md` §6 测试要求："Path matching covers child `cwd` and exact `workspace_roots`."

### 1.4 Tauri 命令

| 命令 | 签名 | 行为 |
| --- | --- | --- |
| `list_codex_sessions` | `(repository_path: string) -> CodexSessionSummary[]` | 扫描并返回当前仓库相关的 session 摘要（metadata only），按 `updated_at` 倒序。 |
| `import_latest_codex_session` | `(repository_path: string) -> ManualReviewSessionResult` | 取最新匹配 session，创建 `agent_sessions` 行（`agent_source = "codex"`），捕获当前 Git snapshot，复用 Review Session 持久化输出。 |

导入产物复用 `ReviewSessionSummary` / `ReviewSessionDetails`，前端无需为 Codex 来源单独渲染分支。`agent_source = "codex"` 是区分手动 Activity（`manual`）的唯一字段。

### 1.5 错误矩阵

- 空 repository path → `Validation`。
- 无匹配 Codex session → 可恢复 `Validation`（UI 显示可恢复错误，手动 Activity 仍可用）。
- `.codex/sessions` 目录或 jsonl 不可读 → `RepositoryAccess` 或 `Validation`。
- 非 Git 仓库或路径不可读 → 走 `get_repository_status` 的 repository 错误。

### 1.6 当前限制（非契约，记录现状）

- 导入的是**最新**匹配 session，暂不提供候选 session 列表选择。
- 重复点击会再次导入最新 session；`external session id` 去重尚未实现。
- Activity 标题暂用 `Codex <session-id>`，未从 transcript 提取用户首条需求摘要。

---

## 2. Codex Turn Event Parser

### 2.1 定位

把 Codex JSONL 解析成结构化 `TurnEvent`，让 Review Workspace 能区分用户输入、注入上下文、prompt 类指令、agent 回复、工具调用/结果、可审计推理摘要，**且不暴露隐藏的 chain-of-thought**。解析产物挂在 `SessionTurn.events[]` 和 `SessionTurn.event_counts` 上。

### 2.2 数据模型（与 `contracts.md` 一致）

```text
TurnEventKind
  userInput | contextInjection | systemPrompt | developerPrompt
  | agentMessage | toolCall | toolResult | reasoningSummary | rawTranscript

TurnEvent
  kind: TurnEventKind
  source
  title
  summary
  excerpt
  redacted
  timestamp?

TurnEventCounts
  userInput, contextInjection, systemPrompt, developerPrompt,
  agentMessage, toolCall, toolResult, reasoningSummary, rawTranscript
```

### 2.3 事件分类规则

`event_kind(payload, role, excerpt)` 按以下优先级判定 `TurnEventKind`（见 `codex_turns.rs`）：

1. payload `event_type` 含 `reasoning` 或 excerpt 含 `reasoning summary` → `ReasoningSummary`。
2. 命中上下文注入特征 → `ContextInjection`。
3. system prompt 特征 → `SystemPrompt`。
4. developer prompt 特征 → `DeveloperPrompt`。
5. assistant role 文本 → `AgentMessage`。
6. 工具结果特征 → `ToolResult`。
7. user role 文本 → `UserInput`。
8. 兜底 → `RawTranscript`。

`ToolCall` 事件由 `command_event()` 从 `TurnCommand` 派生，不依赖上述文本分类。

### 2.4 渐进加载与 counts

- **shell 层**：`SessionTurnShell` 只暴露 `event_counts`，不返回完整 `events[]` 文本。UI 可据此显示 prompt/tool/context 是否可用，无需加载深文本。
- **deep 层**：`ReviewSessionTurnDetail` 才返回完整 `TurnEvent[]`，且仅在用户展开某个 Turn / Prompt / Insight scope 时按需加载。
- 该分层对应 `contracts.md` Manual Review Session Contract §3.1 的 `fast` / `shell` / `deep` 三级契约。

### 2.5 Redaction 边界（关键安全约束）

| 规则 | 实现位置 | 说明 |
| --- | --- | --- |
| 摘要不回显凭证字段 | `collect_text()` | 遍历对象时跳过 key ∈ `{auth, token, role, type, command}`，使 `auth` / `token` 等字段不进入 summary/excerpt。 |
| 摘要长度有界 | `summarize()` | `SUMMARY_LIMIT` 截断，避免长 transcript 泄漏。 |
| 隐藏推理链不暴露 | `event_kind()` + 契约 | 仅保留 `ReasoningSummary`（可审计摘要），**不暴露**隐藏 chain-of-thought。 |
| `redacted` 标记透传 | `TurnEvent.redacted` / `TurnTranscriptEntry.redacted` | 新生成事件默认 `redacted = false`；既有 transcript entry 的 `redacted` 标记原样透传。 |

> 与 `contracts.md` 一致："Deep Turn detail may include bounded, redacted `TurnEvent[]` entries for user input, context injection, prompt-like input, agent messages, tool calls/results, and 可审计推理摘要. It must not expose hidden chain-of-thought." 以及 "Codex imports may store bounded, redacted `TurnTranscriptEntry` excerpts for review, with `redacted = true` when sensitive-looking content is removed."

### 2.6 兼容性

- 解析保留既有 Session/Turn 加载行为与 legacy transcript 兼容：Turn 详情和 AI Insight 渲染 Prompt Trace 分组，缺失结构化事件时回退到 legacy transcript。
- `raw transcript content is not persisted in this MVP contract`（见 `contracts.md`）：Codex 导入只存有界、redacted 的 `TurnTranscriptEntry` excerpt，不存完整原文。

---

## 3. 交叉引用

- 完整字段定义与变更纪律见 `.trellis/spec/shared/contracts.md`：
  - Codex Session Adapter Contract（§1 Scope/Trigger、§2 Signatures、§3 Contracts、§4 错误矩阵、§6 Tests Required）。
  - Manual Review Session Contract §3.1 Progressive Loading Tiers + `SessionTurn` / `SessionTurnShell` / `TurnEvent*` 模型族。
- 项目能力地图见 `.trellis/spec/guides/project-capabilities.md`（按任务集群汇总入口文件与契约）。
- Codex ↔ Pi 工作流与平台集成对照见 `.pi/skills/trellis-meta/references/codex-to-pi/`。

---

## Change Discipline

本文记录的是已交付特性的现状架构，**不新增字段、不改契约**。当 Codex 适配器或 Turn Event 解析的行为发生变化时：

1. 先更新 `.trellis/spec/shared/contracts.md` 对应契约段（字段、签名、错误矩阵、Tests Required）。
2. 同步更新本文的「扫描路径 / 匹配规则 / 事件分类 / Redaction 边界」小节，保持与 contracts.md 不矛盾。
3. 若改动跨 Rust ↔ TypeScript 边界，按 contracts.md 的 Change Discipline 同时更新两侧模型与测试 fixture。
4. 引用本文的任务（通过 `implement.jsonl` / `check.jsonl`）应在 jsonl `reason` 中注明引用的是哪一小节（如 "Codex Turn Event redaction 边界"）。
