# 平台集成对照（Codex ↔ Pi）

> **Purpose**: Codex 与 Pi 的平台集成机制对照表 + Pi 扩展/agent 审查（D1/D2）结论。来源：`.codex/`、`.pi/`、`.pi/skills/trellis-meta/references/platform-files/platform-map.md`、`.pi/skills/trellis-meta/references/local-architecture/context-injection.md`。

---

## 1. 集成机制对照表

| 维度 | Codex | Pi |
| --- | --- | --- |
| **主目录** | `.codex/` | `.pi/` |
| **配置文件** | `.codex/config.toml`（项目级 Codex 默认值，`project_doc_fallback_filenames = ["AGENTS.md"]`）+ 用户级 `~/.codex/config.toml`（feature flags） | `.pi/settings.json`（`extensions` / `skills` / `prompts` / `packages`） |
| **Hook/扩展注册** | `.codex/hooks.json`（注册 `UserPromptSubmit` → `.codex/hooks/inject-workflow-state.py`）；`.codex/hooks/*.py` Python 脚本 | `.pi/settings.json` 的 `extensions: ["./extensions/trellis/index.ts"]`，TS 扩展注册 `session_start` / `before_agent_start` / `context` / `input` / `tool_call` 事件 + `subagent` 工具 |
| **上下文注入机制** | Python hook 脚本：`session-start.py`（SessionStart 注入 overview）、`inject-workflow-state.py`（每轮 UserPromptSubmit 注入 `<workflow-state>` breadcrumb + `<codex-mode>` banner） | TS 扩展 `index.ts`：`before_agent_start` 注入 task context（prd/info/jsonl）+ per-turn breadcrumb+overview 到 systemPrompt；`input` 注入 per-turn 到 additionalContext；`buildSessionOverview()` 内部 spawn `get_context.py` |
| **workflow-state 解析** | `inject-workflow-state.py` 读 workflow.md 的 `[workflow-state:*]` 块，按 `codex.dispatch_mode` 决定是否追加 `-inline`（`resolve_breadcrumb_key`） | `index.ts` `buildWorkflowStateBreadcrumb()` 读 workflow.md 块，用 `task.json.status` 直查（无 `-inline` 逻辑） |
| **Agent 定义格式** | `.codex/agents/*.toml`（`name` / `description` / `sandbox_mode` / `developer_instructions`，TOML） | `.pi/agents/*.md`（YAML frontmatter `name` / `description` / `tools` + Markdown body） |
| **Agent 定义位置** | `.codex/agents/`（`trellis-implement.toml` / `trellis-check.toml` / `trellis-research.toml`） | `.pi/agents/`（`trellis-implement.md` / `trellis-check.md` / `trellis-research.md`） |
| **Skill 目录** | `.agents/skills/`（**共享**层，Codex 写入；详见 platform-map.md） | `.pi/skills/`（Pi 专属） |
| **Command/Prompt 目录** | Codex 走 `.codex/` + 共享 `.agents/skills/`；命令以 prompt/skill 形式承载 | `.pi/prompts/`（`trellis-continue.md` / `trellis-finish-work.md`）+ `.pi/skills/` + settings.json `enableSkillCommands: true` |
| **Sub-agent 派发** | Codex CLI `codex exec`；inline 模式 main agent 直接改代码，sub-agent 模式才派发 | Pi 扩展 `subagent` 工具 → `runPi()` spawn `pi --mode text --no-session` 子进程，注入 prd/info/jsonl + agent 定义 |
| **Session identity 环境变量** | `CODEX_SESSION_ID` / `CODEX_THREAD_ID`（产生 `codex_*` context key） | `PI_SESSION_ID` / `PI_SESSIONID`（产生 `pi_*` context key）；`TRELLIS_CONTEXT_ID` 覆盖；回退 `pi_process_*` / `pi_transcript_*` |
| **平台分组（skill routing）** | `[codex-inline, Kilo, Antigravity, Windsurf]`（inline 用 `trellis-before-dev`）或 `[codex-sub-agent, ...]` | `[Claude Code, Cursor, OpenCode, codex-sub-agent, Kiro, Gemini, Qoder, CodeBuddy, Copilot, Droid, Pi]`（派发 sub-agent） |

> 平台文件位置矩阵见 `.pi/skills/trellis-meta/references/platform-files/platform-map.md`；context 注入模型见 `.pi/skills/trellis-meta/references/local-architecture/context-injection.md`。

---

## 2. D1 审查：`.pi/extensions/trellis/index.ts`

### 2.1 审查项与结论

| 审查项 | 实现位置 | 结论 |
| --- | --- | --- |
| session_start 注入 overview | `session_start` handler 仅 `getContextKey()` + `ctx.ui.notify(...)`，**不**注入文本；overview 实际由 `before_agent_start` / `input` 的 `buildPerTurnInjection()` → `buildSessionOverview()`（spawn `get_context.py`）注入 | ✅ 行为正确（overview 确有注入，发生在 before_agent_start / input 而非 session_start） |
| before_agent_start 注入 task context + per-turn breadcrumb | `before_agent_start` handler：`systemPrompt = [current, buildTrellisContext(...), buildPerTurnInjection(...)]`（context = prd/info/jsonl；perTurn = workflowState + sessionOverview） | ✅ |
| input 注入 per-turn | `input` handler：`additionalContext` + `systemPrompt` = `buildPerTurnInjection()`（workflowState + sessionOverview） | ✅ |
| tool_call 注入 TRELLIS_CONTEXT_ID 到 bash | `tool_call` handler → `injectTrellisContextIntoBash()`：给 `bash` 工具的 `command` 前置 `export TRELLIS_CONTEXT_ID=<key>;`（已避免重复注入） | ✅ |
| subagent 工具 promptSnippet 符合派发协议 | `subagent` 工具 `promptSnippet` + `promptGuidelines` = `SUBAGENT_DISPATCH_PROTOCOL`，与 workflow.md `[workflow-state:in_progress]` 的 dispatch protocol 一致（要求 prompt 以 `Active task: <path>` 开头） | ✅ |
| subagent 工具注入 task context | `execute` → `runSubagent()` → `buildSubagentPrompt()`：拼接 agent 定义 + `buildTrellisContext()`（prd/info/jsonl）+ delegated task | ✅ |

### 2.2 D1 结论

**无需改动。** Pi 扩展完整覆盖：context key 解析与领养、task context 注入（prd/info/jsonl）、per-turn workflow-state breadcrumb + session-overview、bash 命令的 `TRELLIS_CONTEXT_ID` 注入、subagent 工具的派发协议 promptSnippet。

**精度说明**：overview（`get_context.py` spawn）的注入发生在 `before_agent_start`（写入 systemPrompt）与 `input`（写入 additionalContext），而非 `session_start`。`session_start` 只负责解析 context key 并通过 `ui.notify` 提示用户。这是合理设计——`session_start` 在 Pi 里不一定有可写回的 prompt 通道，per-turn 注入更可靠。

---

## 3. D2 审查：`.pi/agents/*.md`

### 3.1 审查项与结论

| 文件 | 「Load Trellis Context First」prelude | Active task 解析 | jsonl 读取 | Recursion Guard |
| --- | --- | --- | --- | --- |
| `trellis-implement.md` | ✅ Step 1 优先看 dispatch prompt 的 `Active task:` 行，回退 `task.py current --source` | ✅ | ✅ 读 `implement.jsonl`，跳过无 `file` 字段的 seed 行，缺 curated 条目时回退 prd-only + `get_context.py --mode packages` | ✅「Recursion Guard」段：禁止 spawn 另一个 implement/check |
| `trellis-check.md` | ✅ 同上（读 `check.jsonl`） | ✅ | ✅ | ✅「Recursion Guard」段：禁止 spawn 另一个 check/implement |
| `trellis-research.md` | 无 prelude（research 不读 dispatch prompt 的 `Active task:` 行）；`Core Responsibilities` #1 直接用 `task.py current --source` 解析 active task | ✅（Pi 扩展注入 `TRELLIS_CONTEXT_ID` 使 `task.py current` 生效） | N/A — research 不读 jsonl（Pi 扩展 `TRELLIS_AGENT_JSONL` 无 research 映射） | ✅ 隐含（research 不派发 sub-agent）；`Scope Limits`：只写 `{task-dir}/research/`，不改代码/spec/platform config |

三个 agent 定义与 sub-agent 派发协议在 Pi 上的表现：
- **implement/check** 含「Load Trellis Context First」prelude：优先从 dispatch prompt 首行 `Active task: <path>` 解析任务路径，回退 `task.py current --source`（class-2 fallback 契约；Pi 上扩展已注入 `TRELLIS_CONTEXT_ID`，两条路径解析到同一 task）。
- **research 无该 prelude**，直接用 `task.py current --source` 解析 active task——不读 dispatch prompt 的 `Active task:` 行。该行对 research 是冗余 fallback；Pi 上扩展注入 `TRELLIS_CONTEXT_ID` 已使 `task.py current` 生效，故 research 不补 prelude 也能正常工作。
- implement/check 都读 jsonl 并跳过 seed 行，缺 curated 条目时回退 prd-only + 自行选 spec。**research 不读 jsonl**（Pi 扩展 `TRELLIS_AGENT_JSONL` 只映射 implement/check）。
- implement/check 都有明确 Recursion Guard，避免 sub-agent 嵌套派发。
- research 的 `Scope Limits` 限定只写 `{task-dir}/research/`，不改代码/spec/platform config。

### 3.2 D2 结论

**无需改动。** 三个 Pi agent 定义在 Pi 上与 sub-agent 派发协议一致：implement/check 的 prelude + jsonl 读取 + Recursion Guard 齐备；research 虽无 prelude、不读 jsonl，但靠 Pi 扩展注入 `TRELLIS_CONTEXT_ID` 使 `task.py current` 解析 active task，且 `Scope Limits` 限定只写 research/。三者均无需修改。

---

## 4. 交叉引用

- 平台文件矩阵：`.pi/skills/trellis-meta/references/platform-files/platform-map.md`。
- context 注入模型（session-start / workflow-state / sub-agent context / JSONL 读取规则 / active task）：`.pi/skills/trellis-meta/references/local-architecture/context-injection.md`。
- Pi 扩展源码：`.pi/extensions/trellis/index.ts`。
- Pi agent 定义：`.pi/agents/trellis-implement.md` / `.pi/agents/trellis-check.md` / `.pi/agents/trellis-research.md`。
- Codex hook 脚本：`.codex/hooks/inject-workflow-state.py` / `.codex/hooks/session-start.py`、注册 `.codex/hooks.json`。
- 工作流对照与 workflow-state 校验（B3）：`./workflow-adaptation.md`。
