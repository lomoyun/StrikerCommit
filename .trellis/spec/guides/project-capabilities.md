# 项目能力地图

> **Purpose**: 汇总 Codex 时期构建的主要任务集群，让任何平台 AI（含 Pi session）一读就知道项目构建了什么、关键契约在哪、入口文件是什么。本图是平台无关的，放在 `.trellis/spec/` 供 `implement.jsonl` / `check.jsonl` 引用。

---

## 项目定位

StrikerCommit（内部代号 ADW）是一个 Tauri 桌面应用：Rust（`src-tauri/`）持有核心行为与持久化，React（`src/`）持有交互。核心产品链是只读事实链：

```text
Git Repo -> Session -> Turn -> File -> Diff / Risk / Commit
```

用户在事实之上做归因、审查、提交决策，**不改写事实本身**。所有跨 Tauri 边界的 IPC payload 由 `.trellis/spec/shared/contracts.md` 统一约束。

## 集群总览

| # | 集群 | 根任务 | 关键命令/入口 |
| --- | --- | --- | --- |
| 1 | Codex Session Adapter | `06-11-codex-session-adapter-mvp` | `list_codex_sessions` / `import_latest_codex_session` |
| 2 | Git Visualization MVP | `06-12-06-12-git-visualization-mvp` | `get_git_visualization` / `get_git_branch_log` |
| 3 | Session Progressive Loading | `06-18-session-progressive-loading-architecture` | `get_review_session_shell` / `get_review_session_turn_detail` 等 |
| 4 | Turn Event Prompt Trace | `06-22-06-22-turn-event-prompt-trace` | `codex_turns.rs` 解析 + `turnEventModel.ts` |
| 5 | Attribution Workbench | `06-23-attribution-workbench-roadmap` | `reviewContextModel.ts` / `evidenceModel.ts` |
| 6 | Fact Chain Workbench Extensions | `06-23-fact-chain-workbench-extensions` | `factChainModel.ts` / `ContextPackDock.tsx` / `curatedReviewModel.ts` / `latestTurnUndoModel.ts` |

---

## 1. Codex Session Adapter

**架构摘要**：只读扫描本机 `%USERPROFILE%\.codex\sessions\**\*.jsonl`，按 `cwd`（含子目录）/ `workspace_roots`（精确）匹配当前仓库，取最新匹配 session 导入为 Review Activity。导入复用既有 Git snapshot + Review Session 持久化，写入 `agent_source = "codex"`。不读 `auth.json`、不读完整 transcript、不写回 Codex 文件。

**关键契约**：`contracts.md` → Codex Session Adapter Contract（Scope、Signatures、Contracts、错误矩阵、Tests Required）。架构与 redaction 边界见 `.trellis/spec/guides/codex-features.md` §1。

**入口文件**：
- 后端：`src-tauri/src/codex_sessions.rs`、`src-tauri/src/codex_session_files.rs`、`src-tauri/src/commands/codex_sessions.rs`
- 前端：Activities 面板 Codex 导入入口（`src/features/workspace/WorkspaceSessionList.tsx` 区域）
- 文档：`docs/codex-session-adapter.md`

## 2. Git Visualization MVP

**架构摘要**：只读 Git Board，可视化分支/HEAD/upstream/ahead-behind/dirty 状态，并把未提交变更组织成**虚拟** Changelist / Lane（task / related / debug / temp / untracked / current）。Lane 是 ADW 派生分组，**不**对应真实 Git branch / worktree。点击文件复用既有 diff 加载，不执行任何 stage/commit/push/checkout。

**关键契约**：`contracts.md` → Git Visualization Contract。`GitVisualization` / `GitBranchLog` / `GitLane` / `GitVisualFile` / `GitCommitNode` 模型族；`index_state` / `worktree_state` 是 porcelain 派生展示标签，非命令输入。

**入口文件**：
- 后端：`src-tauri/src/repository/mod.rs`（Git visualization service）、`src-tauri/src/commands/repository.rs`
- 前端：`src/features/workspace/V2GitBoard.tsx`、`src/features/workspace/gitBindingModel.ts`

## 3. Session Progressive Loading

**架构摘要**：把 Session 加载拆成三级渐进层级，避免大 Session 阻塞 UI。`fast`（Overview/列表用 `ReviewSessionSummary`）→ `shell`（Session 头/Turn 时间线/文件列表用 `ReviewSessionShell`，含 `SessionTurnShell[]` 与 `event_counts`，排除深文本）→ `deep`（选中 Turn / 文件 / Prompt / Insight scope 才按需加载 `ReviewSessionTurnDetail` / `ReviewSessionFileDiff` / `ReviewSessionInsight`）。各面板独立可用，深请求慢/失败不阻塞列表与 shell；刷新期间保留 stale UI 数据。

**关键契约**：`contracts.md` → Manual Review Session Contract §3.1 Progressive Loading Tiers + `ReviewSessionShell` / `ReviewSessionShellResult` / `ReviewSessionTurnDetail` / `ReviewSessionFileDiff` / `ReviewSessionInsightScope`。

**入口文件**：
- 后端：`src-tauri/src/commands/sessions.rs`（`get_review_session_shell` / `get_review_session_turn_detail` / `get_review_session_file_diff` / `get_review_session_insight`）
- 前端：`src/features/workspace/progressiveLoadingModel.ts`、`src/features/workspace/V2TurnTimeline.tsx`、`src/features/workspace/V2ScopedDiffPane.tsx`、`src/features/workspace/V2InsightRail.tsx`

## 4. Turn Event Prompt Trace

**架构摘要**：把 Codex JSONL 解析成结构化 `TurnEvent`，让 Review Workspace 区分用户输入 / 注入上下文 / system·developer prompt / agent 回复 / 工具调用·结果 / 可审计推理摘要，**不暴露隐藏 chain-of-thought**。shell 层只暴露 `event_counts`，完整 `events[]` 文本 deep 层按需加载。Turn 详情与 AI Insight 渲染 Prompt Trace 分组，缺失结构化事件时回退 legacy transcript。

**关键契约**：`contracts.md` → Manual Review Session Contract §3.1 + `TurnEventKind` / `TurnEvent` / `TurnEventCounts` / `SessionTurn` / `SessionTurnShell` 模型族。架构与 redaction 边界见 `.trellis/spec/guides/codex-features.md` §2。

**入口文件**：
- 后端：`src-tauri/src/codex_turns.rs`（解析与 redaction）、`src-tauri/src/commands/sessions.rs`
- 前端：`src/features/workspace/turnEventModel.ts`、`src/features/workspace/V2TurnScopePanel.tsx`

## 5. Attribution Workbench

**架构摘要**：把 StrikerCommit 从 diff viewer 升级为归因与提交决策工作台。核心是让跨工作台的 Turn / File / Commit 归因成为一等可点击对象：全局 `ReviewContext` 在 Overview / Session / Changes 间恢复 `view/sessionId/turnId/filePath/commitProposalId`；Commit Panel 升级为 Commit Plan Proposal Stack；统一 evidence language；Overview 成为关系导航器；明确归因数据持久化边界。每个子任务都有强制 pre-execution validation gate。

**关键契约**：`contracts.md` → Manual Review Session Contract + `ReviewSessionInsight` / `ReviewSessionInsightScope`。Evidence level 语言：Captured / Scanned / Assigned / Inferred / Known。

**入口文件**：
- 前端：`src/features/workspace/reviewContextModel.ts`、`src/features/workspace/evidenceModel.ts`、`src/features/workspace/commitProposalModel.ts`、`src/features/workspace/V2CommitRail.tsx`、`src/features/workspace/WorkspaceOverview.tsx`
- 后端：`src-tauri/src/commands/sessions.rs`（insight scope）、`src-tauri/src/commands/commit.rs`

## 6. Fact Chain Workbench Extensions

**架构摘要**：在归因工作台之上建立不可变事实链模型：`Git -> Session -> Turn -> File -> Diff/Commit` 是只读事实层，用户只能创建派生对象（视图、引用、批注、Context Pack、撤销建议），不能改写事实。分为 5 个阶段：Foundation（fact/derived/proposal/command 分类法 + graph builder）→ Graph v1（Overview 分层 DAG 图谱）→ Context Pack Dock → Curated Review View → Latest Turn Undo。

**关键契约**：`contracts.md` → Manual Review Session Contract（事实层复用 Review Session 模型）+ 派生层模型在前端 `*Model.ts`。事实/派生边界是核心约束：Commit 列区分真实 commit / Known attribution / Inferred attribution / Commit Proposal。

**入口文件**：
- 前端：`src/features/workspace/factChainModel.ts`、`src/features/workspace/factChainGraphPresenter.ts`、`src/features/workspace/FactChainGraphPanel.tsx`

### 6.1 Fact Chain Foundation + Graph v1

**架构摘要**：定义不可变 fact / derived / proposal / command 分类法与 graph builder；把 Overview 静态关系总览升级为分层 DAG / Sankey 风格事实图谱，支持选择驱动的节点高亮、导航、文件 lane 分组、review mode 交互。

**关键契约**：事实层不可变；派生对象不替代 raw Session 默认主路径。Evidence 边语义见 Attribution Workbench。

**入口文件**：`src/features/workspace/factChainModel.ts`、`src/features/workspace/factChainGraphPresenter.ts`、`src/features/workspace/FactChainGraphPanel.tsx`

### 6.2 Context Pack Dock v1

**架构摘要**：从历史 Turn / Prompt / File 片段沉淀可复用上下文资产：定义引用模型（context item）、来源 provenance、成色 quality、时效 staleness 检测、导出 seed 文本、反馈 feedback loop，以及多处 save entry points。Dock 是派生对象，不替代 raw Session。

**关键契约**：context item 引用事实层片段；staleness 在事实层变化时标记派生引用过期；导出为可移植文本 seed。

**入口文件**：`src/features/workspace/ContextPackDock.tsx`、`src/features/workspace/contextPackModel.ts`

### 6.3 Curated Review View v1

**架构摘要**：在事实之上创建显式 curated 模式：Turn 隐藏 / 恢复 / 重排、source badges（区分 raw vs curated 来源）、raw session toggle（回退到原始视图）、downstream disclosure（披露下游派生影响）、persistence draft（草稿态持久化）。Curated View 是派生对象，**不替代** raw Session 的默认主路径。

**关键契约**：curated 视图必须诚实标识来源；raw toggle 始终可回退事实层。

**入口文件**：`src/features/workspace/curatedReviewModel.ts`

### 6.4 Latest Turn Undo Plan v1

**架构摘要**：只允许撤销 timeline 栈顶的最新 Turn。流程：eligibility gate（仅最新 turn）→ impact audit（影响审计）→ git command generator（生成可复制的 Git 命令）→ confirmation UI → soft state restore（软状态恢复引导）。**第一阶段只生成命令和安全检查，不自动执行 Git**；Undo 是 planned 态。

**关键契约**：只针对栈顶 Turn；生成命令需 confirmation；不自动执行真实 Git mutation（与 Git Visualization 一样遵循只读/显式确认原则）。

**入口文件**：`src/features/workspace/latestTurnUndoModel.ts`、`src/features/workspace/V2TurnTimeline.tsx`（栈顶 Undo 入口）

---

## 交叉引用

- **共享契约**：`.trellis/spec/shared/contracts.md`（所有跨边界模型、错误矩阵、变更纪律的单一事实源）。
- **Codex 特性架构**：`.trellis/spec/guides/codex-features.md`（Session Adapter + Turn Event Parser 的架构、redaction 边界，与本文集群 1 / 4 互补）。
- **思考指南**：`.trellis/spec/guides/cross-layer-thinking-guide.md`、`.trellis/spec/guides/code-reuse-thinking-guide.md`（跨层与复用决策）。
- **Codex ↔ Pi 迁移文档**：`.pi/skills/trellis-meta/references/codex-to-pi/`（工作流适配、平台集成、运行时迁移、任务约定）。

## Change Discipline

- 新增任务集群完成后，在「集群总览」表追加一行，并补对应小节（summary / 契约 / 入口文件）。
- 入口文件路径变化时同步更新本文；契约字段变化先改 `contracts.md`，再在本文指向新契约段。
- 本文只记架构摘要与入口，不复制契约字段全文——字段以 `contracts.md` 为准，避免双源漂移。
