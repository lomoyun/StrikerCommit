# Save To Context Entry Points

## 执行前校验

产品实现目标：在可复用材料旁提供 `Save to context` 入口。

当前代码和功能是否实现：未实现。Turn、Prompt trace、Diff 可查看但不能保存为引用资产。

差多少：缺少入口组件、item builder、重复保存处理。

任务评估：中等风险。入口不能让 Session 页面变拥挤。

执行边界：保存的是引用和摘要，不复制完整大文本到全局状态。

验收证据：从 Turn、user input、context injection、prompt trace、file diff 保存后出现在 dock。

