# Graph Node Highlight and Deep Link

## 执行前校验

产品实现目标：点击任意图谱节点，高亮上下游链路并深链到对应工作区对象。

当前代码和功能是否实现：部分实现。Relationship node 可跳转，但没有链路高亮。

差多少：缺少 graph traversal、dim unrelated、selected/highlight 分层状态。

任务评估：中等风险。重点是选中态不能和短暂高亮态混淆。

执行边界：导航只改变 `ReviewContext`；不触发 Git 操作或数据修改。

验收证据：点击 Git/Session/Turn/File/Proposal 节点后，目标对象高亮且 URL/query 或上下文保持一致。

