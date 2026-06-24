# 任务约定对齐（Codex inline ↔ Pi sub-agent）

> **Purpose**: 对照 Codex inline 模式与 Pi sub-agent 模式在 Phase 1.3（jsonl 策展）上的差异，并给出后续 Pi 任务的 jsonl 策展约定。结论来自 `.trellis/workflow.md`、`.trellis/config.yaml`、`.pi/extensions/trellis/index.ts`。

---

## 1. 核心差异：Phase 1.3 jsonl 策展

| 维度 | Codex inline（`codex.dispatch_mode=inline`，默认） | Pi sub-agent |
| --- | --- | --- |
| Phase 1.3 是否必需 | **跳过** | **必需** |
| 谁读 spec 上下文 | main session 在 Phase 2 直接 load `trellis-before-dev` 自己读 | `trellis-implement` / `trellis-check` sub-agent 通过 `implement.jsonl` / `check.jsonl` 注入读 |
| jsonl 文件作用 | 无 sub-agent 可注入，jsonl 不被消费 | sub-agent 启动时被 Pi 扩展 `readJsonlFiles()` 读取并拼进 prompt |
| 对应 workflow-state 块 | `[workflow-state:planning-inline]` | `[workflow-state:planning]` |

### 1.1 Codex inline 跳过 jsonl 的根因

`.trellis/config.yaml` 的 `codex.dispatch_mode` 注释明确：

> Default ("inline") makes the main Codex agent edit code directly because Codex sub-agents run with `fork_turns="none"` isolation and can't inherit the parent session's task context.

Codex sub-agent 以 `fork_turns="none"` 隔离运行，**无法继承父 session 的 task context**，所以默认让 main agent 直接改代码。既然没有 sub-agent，也就没有 jsonl 注入目标——Phase 1.3 跳过，main session 在 Phase 2.1 通过 `trellis-before-dev` skill 自己加载 spec。`[workflow-state:planning-inline]` breadcrumb 也写明："Phase 1.3 jsonl curation is skipped in inline dispatch mode — the main session loads `trellis-before-dev` directly in Phase 2 and reads spec context itself, so there is no sub-agent to inject jsonl into."

### 1.2 Pi 必需 jsonl 的根因

Pi 是 sub-agent 平台：Phase 2.1 / 2.2 由 main session 派发 `trellis-implement` / `trellis-check` sub-agent（`.pi/extensions/trellis/index.ts` 的 `subagent` 工具 + `runPi()` 子进程）。sub-agent 是独立的 `pi --mode text --no-session` 子进程，**看不到 main session 的内存**，只能靠 prompt 注入拿到上下文。

Pi 扩展的 `buildTrellisContext()` → `readJsonlFiles()` 会把 `implement.jsonl` / `check.jsonl` 里每个 `{"file":..., "reason":...}` 条目指向的 spec/research 文件内容拼进 sub-agent prompt。所以 jsonl 是 sub-agent 获取 spec 上下文的**唯一通道**。跳过 jsonl 策展 = sub-agent 拿不到 spec = 容易写出违反契约的代码。

`[workflow-state:planning]` breadcrumb 强制要求："before `task.py start`, you MUST curate `implement.jsonl` and `check.jsonl`... You may skip only if the jsonl already has agent-curated entries (the seed `_example` row alone doesn't count)."

---

## 2. Pi 任务 jsonl 策展约定

### 2.1 何时策展

Phase 1.3，在 `task.py start` **之前**。`task.py create` 会用一条自描述的 `_example` seed 行初始化 `implement.jsonl` / `check.jsonl`——seed 行不算策展完成。

### 2.2 文件位置与格式

- 位置：`{TASK_DIR}/implement.jsonl`、`{TASK_DIR}/check.jsonl`（`task.py create` 时已创建）。
- 格式：每行一个 JSON 对象 `{"file": "<repo-root 相对路径>", "reason": "<为什么需要>"}`。
- 读取方（Pi 扩展 `readJsonlFiles` 与 `active_task.py` 一致）**跳过没有 `file` 字段的行**（即 seed `_example` 行）。

### 2.3 该放什么

- **Spec 文件**：`.trellis/spec/<package>/<layer>/index.md` 及具体 guideline 文件（`error-handling.md`、`conventions.md`、`contracts.md`、`codex-features.md`、`project-capabilities.md` 等）。
- **Research 文件**：`{TASK_DIR}/research/*.md` 中 sub-agent 需要查阅的。

### 2.4 不该放什么

- **代码文件**（`src/**`、`packages/**/*.ts`、`src-tauri/**/*.rs`）——这些由 sub-agent 在实现时自己读，不预登记。
- **即将被修改的文件**——同理。

### 2.5 implement.jsonl 与 check.jsonl 的分工

- `implement.jsonl` → 写代码需要的 spec + research。
- `check.jsonl` → 质量检查需要的 spec（check 约定、同样的 research 如需要）。

### 2.6 收尾

- 有真实条目后删除 `_example` seed 行（可选——消费方会自动跳过，但删掉更干净）。
- 策展完成且 prd 定稿后，才运行 `task.py start <task-dir>` 翻转 status 到 `in_progress`。

---

## 3. 后续 Pi 任务规范（约定）

1. **始终策展 jsonl**：任何走 sub-agent 的 Pi 任务，Phase 1.3 不可跳过。仅 seed 行 = 未策展。
2. **只放 spec + research**，不放代码 / 待改文件。
3. **reason 写清楚引用的是哪一段**，便于后续维护者定位（如 `"Codex Turn Event redaction 边界"` 而非 `"codex 相关"`）。
4. **implement / check 分开维护**，按各自 agent 的需要选条目。
5. **discover specs** 用：
   ```bash
   python ./.trellis/scripts/get_context.py --mode packages
   ```
   列出所有 package + spec layer 路径，按任务域挑选。
6. **追加条目**可直编 jsonl，或：
   ```bash
   python ./.trellis/scripts/task.py add-context "$TASK_DIR" implement "<path>" "<reason>"
   python ./.trellis/scripts/task.py add-context "$TASK_DIR" check "<path>" "<reason>"
   ```

---

## 4. 交叉引用

- 工作流 Phase 1.3 全文：`.trellis/workflow.md`（`[Claude Code, ..., Pi]` 与 `[codex-inline, ...]` 两个 platform block）。
- Pi sub-agent 派发协议与 jsonl 注入：`.pi/extensions/trellis/index.ts`（`subagent` 工具 / `buildSubagentPrompt` / `readJsonlFiles`）。
- Pi agent 定义（implement/check/research 都含「Load Trellis Context First」prelude，要求读 jsonl）：`.pi/agents/trellis-implement.md`、`.pi/agents/trellis-check.md`、`.pi/agents/trellis-research.md`。
- Codex inline 模式配置：`.trellis/config.yaml` 的 `codex.dispatch_mode` 注释。
- 全流程 inline ↔ sub-agent 对照表：`./workflow-adaptation.md`。
