# Fact Chain Workbench Extensions

## Completion Record

Completed the five planned implementation phases:

- Phase 0 Fact Chain Foundation: immutable fact/derived/proposal/command taxonomy and graph builder.
- Phase 1 Fact Chain Graph v1: Overview graph UI and selection-driven highlighting/navigation.
- Phase 2 Context Pack Dock v1: reusable context references, provenance, quality, staleness, feedback, export, and seed text.
- Phase 3 Curated Review View v1: explicit curated mode with Turn hiding, restore, reorder, source badges, raw toggle, and downstream disclosure.
- Phase 4 Latest Turn Undo Plan v1: latest-turn-only command plan, impact audit, copyable Git commands, recovery guidance, and soft Undo planned state.

Validation passed after implementation: `npm run test:review-session`, `npm run build`, `npm run lint`, and Trellis task validation for each phase task.

## Goal

将 StrikerCommit 从“归因与提交决策工作台”继续升级为基于不可变事实链的 AI Coding 审查与复用工作台。核心原则是：Git -> Session -> Turn -> File -> Diff/Commit 是只读事实链，用户只能创建派生的视图、引用、批注、Context Pack、撤销建议，不能改写事实本身。

## What I already know

- 当前工作台已经分为 Overview / Session / Changes 三个主视图。
- 已实现全局 `ReviewContext`，用于跨视图恢复 `view/sessionId/turnId/filePath/commitProposalId`。
- 已实现 Session/File/Turn/Commit Proposal 的部分可点击归因链。
- 已实现 Commit Proposal Stack，但它仍是提交建议，不是真实 Git commit 历史。
- 已实现 Evidence Level 语言：Scanned / Captured / Assigned / Inferred / Known 的方向已经确立。
- 当前 Overview 的关系总览仍偏静态导航，尚未成为完整的分层事实图谱。
- 用户提出四个新功能：
  - 关系知识图谱：只读呈现 Git -> Session -> Turn -> File -> Commit 的方向流。
  - Review 层拼接：在事实之上创建 Curated View。
  - Context Pack：从历史 Turn/Prompt/File 片段中沉淀可复用上下文资产。
  - 最新 Turn 撤回：只允许撤销 timeline 栈顶 Turn，并由 Git 命令执行真实回退。

## Assumptions

- 事实层不可变：原始 Session、Turn、File、Diff、Git commit 关系不能被 UI 编辑覆盖。
- `Commit` 列需要区分真实 commit、Known attribution、Inferred attribution、Commit Proposal。
- Curated View 和 Context Pack 都是派生对象，不应该替代 raw Session 的默认主路径。
- 最新 Turn 撤回第一阶段只生成命令和安全检查，不自动执行 Git。

## Requirements

- 建立清晰的事实层与派生层边界。
- 将 Overview 的静态关系总览升级为分层 DAG / Sankey 风格的事实图谱。
- 为 Review 层拼接定义 Curated View 数据模型与诚实标识。
- 为 Context Pack 定义引用模型、来源、成色、时效与导出方式。
- 为最新 Turn 撤回定义安全边界：仅栈顶、校验文件后续变更、生成 Git 命令、不直接执行。
- 将 roadmap 落地为 Trellis 阶段大任务和可执行子任务，每个任务执行前必须记录：
  - 产品实现目标
  - 当前代码和功能是否实现
  - 差多少
  - 任务评估
  - 执行边界
  - 验收证据

## Acceptance Criteria

- [ ] 用户能理解 Git -> Session -> Turn -> File -> Commit/Proposal 的完整方向关系。
- [ ] UI 明确区分事实、推断、人工指定、派生视图和可执行建议。
- [ ] Curated View 不会隐藏自己被编辑过的事实。
- [ ] Context Pack 中每条料都能追溯回原 Session/Turn，并显示成色与时效。
- [ ] Undo Turn 不允许对非最新 Turn 生成危险回退命令。

## Out of Scope for First MVP

- 自动执行 Git 回退。
- 任意中间 Turn 回退。
- 力导向、漂浮节点式复杂网络图。
- 将 Curated View 作为默认 Session 详情页。
- 用 LLM 自动判断 Context Pack 质量作为唯一依据。

## Technical Notes

- 相关文档：`docs/attribution-workbench-roadmap.md`。
- 详细阶段路线：`phase-roadmap.md`。
- 相关现有基础：
  - `src/features/workspace/reviewContextModel.ts`
  - `src/features/workspace/commitProposalModel.ts`
  - `src/features/workspace/evidenceModel.ts`
  - `src/features/workspace/gitBindingModel.ts`
  - `src/features/workspace/WorkspaceOverview.tsx`
  - `src/features/workspace/WorkspaceChanges.tsx`
- 相关 spec：
  - `.trellis/spec/frontend/component-guidelines.md`
  - `.trellis/spec/frontend/state-management.md`

## Initial Product Assessment

这组想法的主轴是成立的：它把产品从“展示很多面板”升级为“围绕同一条事实链建立不同工作方式”。最大的价值不是新增四个按钮，而是确立事实层不可变、派生层可编辑、真实工作区变更必须交给 Git 的边界。

风险在于四个功能如果同时进入一级界面，会互相争抢用户注意力。推荐收敛成一个分层路线：

1. 先做事实图谱 v1，成为 Overview 的核心导航器。
2. 再做 Context Pack dock，因为它直接承接“复用”的长期产品价值。
3. Curated View 作为 Review 的高级模式，不作为默认路径。
4. 最新 Turn 撤回最后做，先做命令建议和风险校验，不自动执行。

## Phase Tasks

本方向已经拆成 5 个阶段大任务：

1. `06-23-fact-chain-foundation`
2. `06-23-fact-chain-graph-v1`
3. `06-23-context-pack-dock-v1`
4. `06-23-curated-review-view-v1`
5. `06-23-latest-turn-undo-plan-v1`

每个阶段大任务继续拆成小任务，详见 `phase-roadmap.md`。
