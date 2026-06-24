# 工作流适配（Codex inline ↔ Pi sub-agent）

> **Purpose**: Codex 与 Pi 的工作流核心对照表。Codex 默认 inline 模式（main agent 直接改代码），Pi 是 sub-agent 模式（main agent 派发 trellis-implement / trellis-check）。本文给出全流程差异，并附 B3 workflow-state 校验结论。来源：`.trellis/workflow.md`、`.trellis/config.yaml`、`.pi/extensions/trellis/index.ts`、`.codex/hooks/inject-workflow-state.py`。

---

## 1. 全流程对照表

| 维度 | Codex inline（`codex.dispatch_mode=inline`，默认） | Pi sub-agent |
| --- | --- | --- |
| **dispatch_mode 配置** | `.trellis/config.yaml` 的 `codex.dispatch_mode`，默认 `inline`，可改 `sub-agent` | **无此配置**——`codex.dispatch_mode` 是 Codex-only 旋钮，Pi 扩展不读取它；Pi 永远是 sub-agent 模式 |
| **Phase 1.3 jsonl 策展** | **跳过**。main session 在 Phase 2 直接 load `trellis-before-dev` 自己读 spec（无 sub-agent 可注入） | **必需**。策展 `implement.jsonl` / `check.jsonl`，sub-agent 启动时由 Pi 扩展注入 |
| **Phase 2.1 实现** | main session load `trellis-before-dev` → main session 直接改代码 → 跑 lint/typecheck | main session 派发 `trellis-implement` sub-agent（`subagent` 工具 / `runPi()` 子进程），sub-agent 读 jsonl 注入的 spec 后实现 |
| **Phase 2.2 检查** | main session load `trellis-check` skill 自己查 | main session 派发 `trellis-check` sub-agent 复查并直接修 |
| **Phase 3.4 提交** | **main session 驱动** `git commit`（先陈述 commit plan，再执行） | **main session 驱动** `git commit`（同左）——两者都在 main session 提交，sub-agent 禁止 commit |
| **workflow-state 块（planning）** | `[workflow-state:planning-inline]` | `[workflow-state:planning]` |
| **workflow-state 块（in_progress）** | `[workflow-state:in_progress-inline]` | `[workflow-state:in_progress]` |
| **Skill routing 分组** | `[codex-inline, Kilo, Antigravity, Windsurf]`（`trellis-before-dev` 在此组） | `[Claude Code, Cursor, OpenCode, codex-sub-agent, Kiro, Gemini, Qoder, CodeBuddy, Copilot, Droid, Pi]`（派发 sub-agent，**不**用 `trellis-before-dev`） |
| **sub-agent 派发协议** | inline 模式不派发 sub-agent；若 `codex.dispatch_mode=sub-agent` 则派发 prompt 需以 `Active task: <path>` 开头 | 派发 prompt **必须**以 `Active task: <task path from \`task.py current\`>` 开头（Pi 扩展 `subagent` 工具的 `promptSnippet` 已内置此规则） |
| **sub-agent 上下文加载** | inline：main session 自己读；sub-agent 模式：Codex agent `.toml` 定义含「Load Trellis Context First」prelude | Pi agent `.md` 定义（implement/check）含「Load Trellis Context First」prelude（research 无 prelude，靠 `task.py current` + 扩展注入）；Pi 扩展 `buildTrellisContext()` 注入 prd/info（implement/check 额外注入 jsonl；research 无 jsonl） |
| **research 子任务** | main session 直接做并写入 `{TASK_DIR}/research/`（避免 `fork_turns="none"` 隔离导致 trellis-research 解析不到 active task） | 派发 `trellis-research` sub-agent，输出写入 `{TASK_DIR}/research/` |

## 2. 关键差异解读

### 2.1 为什么 Codex 默认 inline

Codex sub-agent 以 `fork_turns="none"` 隔离运行，无法继承父 session 的 task context（见 `.trellis/config.yaml` `codex.dispatch_mode` 注释）。所以默认让 main agent 直接改代码，避免 sub-agent 拿不到上下文。代价是 main session 要自己 load `trellis-before-dev` 读 spec，并跳过 jsonl 策展。

### 2.2 为什么 Pi 是 sub-agent

Pi 的 sub-agent 是独立 `pi --mode text --no-session` 子进程，main session 通过 `subagent` 工具派发，Pi 扩展 `buildTrellisContext()` 把 prd/info/jsonl 注入子进程 prompt，**不依赖**父子 session 继承。因此 Pi 走完整的 sub-agent 派发流程，jsonl 策展是 sub-agent 获取 spec 的唯一通道。

### 2.3 Phase 3.4 提交：两者一致

无论 inline 还是 sub-agent，**提交都在 main session 驱动**：先陈述 commit plan，再 `git commit`，之后才建议 `/trellis:finish-work`。sub-agent（trellis-implement / trellis-check）被明确禁止 `git commit` / `git push` / `git merge`（见 `.pi/agents/trellis-implement.md` Forbidden Operations）。

### 2.4 `codex.dispatch_mode` 是 Codex-only

`.trellis/config.yaml` 的 `codex.dispatch_mode` 只影响 Codex 平台。Pi 扩展 `index.ts` 的 `buildWorkflowStateBreadcrumb()` **不读取** `codex.dispatch_mode`，也不调用 `resolve_breadcrumb_key()`——它直接用 `task.json.status` 作为 lookup key。所以即使 config.yaml 写了 `codex.dispatch_mode: inline`，Pi 也完全忽略。

---

## 3. B3 校验：Pi 命中非 inline 的 workflow-state 块

### 3.1 校验目标

确认 Pi 解析到 `[workflow-state:in_progress]`（plain），**不是** `[workflow-state:in_progress-inline]`；确认 Pi 扩展的 breadcrumb 不含 Codex inline 残留。

### 3.2 实现证据

**Pi 扩展侧**（`.pi/extensions/trellis/index.ts` `buildWorkflowStateBreadcrumb`）：

```ts
const info = readActiveTaskStatus(projectRoot, taskDir);
// ...
lookupKey = info.status;   // 直接用 task.json.status，无 -inline 后缀
// ...
const body = templates[lookupKey] ?? "Refer to workflow.md for current step.";
```

`readActiveTaskStatus()` 读 `task.json.status`（`planning` / `in_progress` / `completed`），直接作为 `templates` 的 lookup key。`templates` 由 `loadWorkflowBreadcrumbs()` 用正则解析 workflow.md 的 `[workflow-state:STATUS]...[/workflow-state:STATUS]` 块得到（STATUS charset `[A-Za-z0-9_-]+`，与 Codex 侧 `inject-workflow-state.py` 的 `_TAG_RE` 同构）。Pi **没有任何**给 key 追加 `-inline` 的逻辑。

**对照 Codex 侧**（`.codex/hooks/inject-workflow-state.py` `resolve_breadcrumb_key`）：

```python
if platform == "codex":
    mode = "inline"  # 默认
    # ... 读 codex.dispatch_mode ...
    return f"{status}-inline" if mode == "inline" else status
return status   # 非 codex 平台原样返回
```

只有 `platform == "codex"` 才会追加 `-inline`；该函数被 Codex 的 `inject-workflow-state.py` 调用，Pi 扩展不调用它。

### 3.3 实测

当前 Pi session 的 `<workflow-state>` breadcrumb（见本 session 注入）命中：

```
Task: codex-to-pi-knowledge-sync (in_progress)
Source: session
...
```

对应 `[workflow-state:in_progress]` 块正文（含 "Main-session default: dispatch the trellis-implement / trellis-check sub-agents"），**不是** `[workflow-state:in_progress-inline]`（后者正文是 "main agent edits code directly. Do NOT dispatch trellis-implement / trellis-check sub-agents"）。两者正文互斥，Pi 命中的是 sub-agent 派发版本，符合 Pi 平台定位。

### 3.4 结论

**Pi 命中 plain `[workflow-state:in_progress]`，breadcrumb 无 Codex inline 残留。无需改动。** Pi 扩展的 `buildWorkflowStateBreadcrumb` 与 Codex 的 `resolve_breadcrumb_key` 是两套独立实现：Pi 用 `task.json.status` 直查，Codex 才按 `codex.dispatch_mode` 追加 `-inline`。两者不会串扰。

---

## 4. 交叉引用

- workflow-state 块全文与编辑契约：`.trellis/workflow.md`（`## Phase Index` 的 4 个 `[workflow-state:*]` 块 + 顶部 BREADCRUMB CONTRACT 注释）。
- Codex inline tag 选择逻辑：`.codex/hooks/inject-workflow-state.py`（`resolve_breadcrumb_key` / `_codex_mode_banner`）。
- Pi 扩展 breadcrumb 实现：`.pi/extensions/trellis/index.ts`（`buildWorkflowStateBreadcrumb` / `loadWorkflowBreadcrumbs` / `readActiveTaskStatus`）。
- jsonl 策展差异详述：`./task-conventions.md`。
- 平台集成机制对照：`./platform-integration.md`。
- Codex 特性架构（被 Pi 任务引用的 spec）：`.trellis/spec/guides/codex-features.md`；契约段见 `.trellis/spec/shared/contracts.md`。
