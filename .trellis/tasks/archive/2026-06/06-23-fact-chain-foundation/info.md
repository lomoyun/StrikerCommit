# Fact Chain Foundation

## 执行前校验

产品实现目标：建立所有扩展能力共享的事实链底座和术语边界。

当前代码和功能是否实现：部分实现。Evidence 和 ReviewContext 是基础，但 taxonomy、graph model、persistence boundary 未统一。

差多少：缺少事实层/派生层分类、节点边模型、证据边语义、导航契约和持久化边界。

任务评估：Phase 0，必须优先执行；不做它会导致后续四个功能模型冲突。

执行边界：以文档、类型、selector、测试为主；不改后端 schema。

验收证据：5 个 Foundation 子任务完成，并能支撑后续 Graph / Context Pack / Curated / Undo。

## 完成记录

- 新增 `src/features/workspace/factChainModel.ts`。
- 覆盖 taxonomy、FactChain graph model、Evidence edge style、FactTarget -> ReviewContext、persistence boundaries。
- 更新 `tests/reviewSessionModel.test.mjs` 与 `tsconfig.review-session-test.json`。
- 验证通过：`npm run test:review-session`、`npm run build`、`npm run lint`、`task.py validate`。
