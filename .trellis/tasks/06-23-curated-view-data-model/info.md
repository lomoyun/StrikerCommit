# Curated View Data Model

## 执行前校验

产品实现目标：定义 Curated Review View 的引用模型。

当前代码和功能是否实现：未实现。只有 raw Session timeline。

差多少：缺少 ordered turn refs、hidden refs、source sessions、annotations、scope metadata。

任务评估：中等风险。必须只保存引用，不复制 Turn 内容。

执行边界：不改 raw Session；不改变 Turn 原始顺序事实。

验收证据：模型能表达 `7 of 11 turns · 2 sessions` 和 annotations。

