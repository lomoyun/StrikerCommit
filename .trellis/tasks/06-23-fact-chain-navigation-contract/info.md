# Fact Chain Navigation Contract

## 执行前校验

产品实现目标：统一图谱节点、Context item、Curated turn、Commit proposal 到 `ReviewContext` 的跳转协议。

当前代码和功能是否实现：部分实现。`ReviewContext` 支持 view/session/turn/file/proposal，但没有 `FactTarget` 映射。

差多少：缺少不同对象到 Overview / Session / Changes 的统一 deep link helper。

任务评估：低到中风险。必须避免破坏当前 selected state 和 URL/localStorage 恢复。

执行边界：只更新导航 helper 与调用处；不改变事实数据结构。

验收证据：测试覆盖 Git、Session、Turn、File、Commit Proposal target 到 ReviewContext 的映射。

