# Curated Downstream Disclosure

## 执行前校验

产品实现目标：基于 Curated View 的 summary、export、Commit Proposal 必须自报范围。

当前代码和功能是否实现：未实现。Commit Proposal 不知道 curated scope。

差多少：缺少 scope metadata 传递和 disclosure copy。

任务评估：中等风险。否则下游用户会误以为看到全貌。

执行边界：不阻止用户基于 curated view 工作，但必须标注。

验收证据：导出或 proposal 中出现 `based on a curated view (7/11 turns)`。

