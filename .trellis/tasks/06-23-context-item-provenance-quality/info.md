# Context Item Provenance and Quality

## 执行前校验

产品实现目标：每条 Context item 显示出处和成色。

当前代码和功能是否实现：未实现。EvidenceLevel 有基础，但没有 item quality。

差多少：缺少 verified / unverified / from reverted 推导规则和 UI。

任务评估：中等风险。不能把 Agent 声称当作 verified。

执行边界：verified 只能来自真实 commit/test/captured evidence；不确定则 unverified。

验收证据：item 显示来源 Session/Turn，可跳回源对象，并显示质量标签。

