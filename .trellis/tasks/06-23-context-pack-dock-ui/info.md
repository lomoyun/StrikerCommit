# Context Pack Dock UI

## 执行前校验

产品实现目标：提供常驻 Context Pack dock 管理当前 pack。

当前代码和功能是否实现：未实现。右侧面板目前是 AI Insight / Commit Panel。

差多少：缺少 pack header、item list、drag reorder、remove、human note、empty state。

任务评估：中等风险。需要和现有右侧面板空间协调。

执行边界：dock 编辑只改引用；不改原 Turn、不改原 Prompt、不改 Diff。

验收证据：dock 显示 `items/sessions/reverted` 计数，支持重排、移除、添加 note。

