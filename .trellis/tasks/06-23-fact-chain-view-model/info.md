# Fact Chain View Model

## 执行前校验

产品实现目标：建立 `FactChainNode`、`FactChainEdge`、`FactChainGraph`，作为图谱、Context Pack、Curated View 的共享基础。

当前代码和功能是否实现：未完整实现。Overview 只有 `RelationshipOverview` 局部节点配置。

差多少：缺少五列节点、边权重、证据等级、目标上下文、折叠状态。

任务评估：中等风险。需要从现有 review session、git visualization、commit proposal 中派生，不应修改原始数据。

执行边界：只写纯函数 selector 和类型；不引入图形库；不改后端。

验收证据：模型测试证明同一输入稳定生成 Git / Session / Turn / File / Commit 列节点和边。

