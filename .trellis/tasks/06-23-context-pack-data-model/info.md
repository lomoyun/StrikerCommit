# Context Pack Data Model

## 执行前校验

产品实现目标：定义 Context Pack 和 Context Pack Item 的前端模型。

当前代码和功能是否实现：未实现。没有 Context Pack 模型。

差多少：缺少 item kind、source ref、quality、staleness、human note、order。

任务评估：中等风险。模型必须只保存引用，不复制完整事实内容。

执行边界：第一版可用前端 draft；不改后端 schema。

验收证据：类型和测试覆盖 user input、context injection、prompt trace、reasoning summary、file diff、human note。

