# Graph Data Adapter

## 执行前校验

产品实现目标：把 Phase 0 的 `FactChainGraph` 转成 Overview 图谱组件可直接消费的 view model。

当前代码和功能是否实现：部分实现。`factChainModel.ts` 已有 `buildFactChainGraph()`；当前 RelationshipOverview 仍是静态关系卡片。

差多少：缺少 Overview presenter、列摘要、节点尺寸、edge path 输入、file lane 输入。

任务评估：中等风险。必须复用 `factChainModel.ts`，避免重复定义第二套事实链模型。

执行边界：不做真实 Git 查询；只消费现有 data、reviewSession、gitVisualization、commitDraft；不改事实层模型语义。

验收证据：单元测试覆盖基础 graph 到 Overview view model 的转换；确认没有重复实现 `buildFactChainGraph()`。
