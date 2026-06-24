# 运行时会话迁移（Codex → Pi）

> **Purpose**: 文档化从 Codex 切换到 Pi 后，`.trellis/.runtime/sessions/` 下的会话指针残留如何处理、Pi 的 session identity 如何解析、以及为何新 Pi session 起始可能看不到 active task。本文面向 Pi session，结论来自 `.trellis/scripts/common/active_task.py` 与 `.pi/extensions/trellis/index.ts` 的实际实现。

---

## 1. `.runtime/sessions/` 是什么

Trellis 的「active task」是 **session-scoped** 的：每个 AI 会话/窗口有自己的当前任务指针，存在 `.trellis/.runtime/sessions/<context_key>.json`。没有稳定的 context key 就没有 active task。

每个指针文件形如：

```json
{
  "platform": "codex",
  "last_seen_at": "2026-06-12T01:26:00Z",
  "current_task": ".trellis/tasks/06-12-06-12-git-visualization-mvp",
  "current_run": null
}
```

`platform` 字段记录写入方，`current_task` 是当前激活的任务目录（repo-root 相对路径）。

## 2. Codex 残留指针：`codex_*.json`

本仓库当前存在两个 Codex 时期写入的残留指针：

```
.trellis/.runtime/sessions/codex_019eaf63-d11b-7532-b36c-ca1f53a8151b.json
.trellis/.runtime/sessions/codex_019ed450-23f0-7aa3-918a-674c93c41541.json
```

它们的 context key 形如 `codex_<CODEX_SESSION_ID>`（见 `active_task.py` `_context_key()`：`{platform_name}_{sanitized_session_id}`）。Codex 通过 `CODEX_SESSION_ID` / `CODEX_THREAD_ID` 环境变量或 hook payload 的 `session_id` 解析出这个 key，再把指针写到对应文件。

**关键点**：这些文件是 Codex 会话的 active-task 状态，Pi **永远不会读取它们**——因为 Pi 的 context key 解析（见 §3）只会产出 `pi_*` / `pi_process_*` / `pi_transcript_*` 前缀，永远不会产出 `codex_*` 前缀。

## 3. Pi 的 context key 解析

Pi 有两条解析路径，**必须产生同一个 key** 才能让 `task.py`（shell 侧）与 Pi 扩展（TS 侧）看到同一个 active task。

### 3.1 Pi 扩展侧（`.pi/extensions/trellis/index.ts` `resolveContextKey`）

按优先级：

1. `TRELLIS_CONTEXT_ID` 环境变量覆盖（显式 override，CLI/子进程用）。
2. `ctx.sessionManager.getSessionId()` → `pi_<sanitizeKey(id)>`。
3. `PI_SESSION_ID` / `PI_SESSIONID` 环境变量 → `pi_<sanitizeKey(id)>`。
4. hook payload 里的 `session_id` / `sessionId` / `sessionID` → `pi_<sanitizeKey(id)>`。
5. `ctx.sessionManager.getSessionFile()` 或 `transcript_path` → `pi_transcript_<sha256(transcript)[0:24]>`。
6. 以上都失败 → 回退到进程级 `pi_process_<hash(projectRoot:pid:now:random)>`（`createProcessContextKey`，每个 Pi 进程独立）。

`adoptExistingContextKey()` 还会尝试：当当前 key 对应的指针文件没有 current_task 时，若 `.runtime/sessions/` 里恰好只有一个带 current_task 的 `pi_process_*`（或任意 `pi_*`）指针，就「领养」它——避免每次 `before_agent_start` / `input` 事件都生成新 process key 导致指针漂移。

### 3.2 `task.py` 侧（`active_task.py` `resolve_context_key`）

当 Pi 扩展通过 `tool_call` hook 把 `export TRELLIS_CONTEXT_ID=<key>; <cmd>` 注入到 AI 调用的 bash 命令时，`task.py` 走 §3.1 第 1 条（`TRELLIS_CONTEXT_ID` override），拿到与 Pi 扩展**完全相同**的 key。这就是 Pi 能让 shell 命令看到同一 active task 的机制。

若没有 `TRELLIS_CONTEXT_ID`，`task.py` 也会回退到 `PI_SESSION_ID` / `PI_SESSIONID`（`active_task.py` `_ENV_SESSION_KEYS` 中 `pi` 对应 `(PI_SESSION_ID, PI_SESSIONID)`）或 transcript path，与扩展侧规则一致。

> 对照 Codex：Codex 用 `CODEX_SESSION_ID` / `CODEX_THREAD_ID`（`active_task.py` 第 50 行），产生 `codex_*` key。两套 key 空间天然隔离。

## 4. 迁移结论：无需迁移

Pi **不需要**把 `codex_*.json` 转换成 `pi_*.json`。原因：

- Pi 每个新会话用全新的 `pi_*` / `pi_process_*` key 起步，与 Codex 的 `codex_*` key 互不相干。
- `codex_*.json` 里的 `current_task` 是 Codex 时期的历史任务状态，Pi 不会读取，也不会污染 Pi 的 active task 解析。
- 任务本身的归属（`task.json`、archive 状态）在 `.trellis/tasks/` 下，与 session 指针解耦——Pi 用 `task.py create` / `task.py start` 会在新的 `pi_*` 指针里写新任务，无需继承 Codex 指针。

## 5. `task.py current` 在新 Pi session 起始可能「无任务」的原因

新开一个 Pi session 时，直到执行 `task.py start <task-dir>` 之前，`.runtime/sessions/` 里**还没有**对应这个 Pi session 的 `pi_*` 指针文件（或指针文件存在但 `current_task` 为空）。因此：

- `task.py current --source` 返回无 active task。
- Pi 扩展的 `<workflow-state>` breadcrumb 命中 `[workflow-state:no_task]`。

这是**预期行为**，不是 bug。流程是：

1. `task.py create "<title>"` 创建任务目录（status=planning），并在 session identity 可用时自动把 per-session 指针指向新任务 → breadcrumb 切到 `[workflow-state:planning]`。
2. `task.py start <task-dir>` 把指针写回（幂等）并翻转 `task.json.status` 为 `in_progress` → breadcrumb 切到 `[workflow-state:in_progress]`。

> 若 `task.py start` 报 session-identity 错误（无 hook 输入的 context key、无 `TRELLIS_CONTEXT_ID`、无 `PI_SESSION_ID`），按错误提示设置 session identity 后重试。Pi 扩展的 `tool_call` hook 注入 `TRELLIS_CONTEXT_ID` 通常已经解决了这个问题。

## 6. 清理策略

`codex_*.json` 残留指针可以**安全删除**，前提是确认没有 Codex 会话还在引用它们：

- `task.py archive <task>` 会删除任何仍指向该被归档任务的 runtime session 文件（含 `codex_*.json`，如果它恰好指向被归档任务）。所以归档历史任务会顺带清理对应指针。
- 对于**不指向任何当前任务**或指向**已归档任务**的 `codex_*.json`，可直接 `rm`——它们只是历史指针，删掉不影响任务数据（任务数据在 `.trellis/tasks/` 与 `archive/`）。
- 删除前可核对 `current_task` 字段：若指向的任务目录已不存在或已在 `archive/` 下，该指针即 stale，可删。

> 本任务（PRD 非目标）**不删除** `.codex/` 运行时残留，仅文档化清理策略。实际清理由开发者按需手动执行。

## 7. 交叉引用

- context key 解析与 active task 机制总览：`.pi/skills/trellis-meta/references/local-architecture/context-injection.md`（Active Task And Context Key 段）。
- Pi 扩展实现：`.pi/extensions/trellis/index.ts`（`resolveContextKey` / `adoptExistingContextKey` / `injectTrellisContextIntoBash`）。
- Python 侧解析与平台 env 映射：`.trellis/scripts/common/active_task.py`（`resolve_context_key` / `_ENV_SESSION_KEYS` / `_context_key`）。
- 工作流状态机契约：`.trellis/workflow.md` 的 `[workflow-state:*]` 块 + `.trellis/spec/cli/backend/workflow-state-contract.md`（若存在）。
