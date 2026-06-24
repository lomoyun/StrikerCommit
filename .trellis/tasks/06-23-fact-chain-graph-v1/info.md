# Fact Chain Graph v1

## 执行前校验

产品实现目标：将 Overview 的关系总览升级为 Git / Session / Turn / File / Commit 五列事实图谱。

当前代码和功能是否实现：部分实现。RelationshipOverview 可导航，但不是分层 DAG / Sankey。

差多少：缺少 graph adapter、layout renderer、边样式、链路高亮、文件 lane、Review 模式。

任务评估：Phase 1，是最先可见的产品价值；依赖 Phase 0 的 Fact Chain model。

执行边界：只做 Review 模式；不做 Reuse 模式、不引复杂图库、不执行 Git。

验收证据：6 个 Graph 子任务完成，Overview 图谱可读、可点、诚实表达证据。

## 完成记录

- 新增 `src/features/workspace/factChainGraphPresenter.ts`。
- 新增 `src/features/workspace/FactChainGraphPanel.tsx`。
- Overview 已使用 `FactChainGraphPanel` 替代旧静态 `RelationshipOverview`。
- 图谱复用 `src/features/workspace/factChainModel.ts`，没有重复定义第二套事实链模型。
- 验证通过：`npm run test:review-session`、`npm run build`、`npm run lint`、`task.py validate`。
