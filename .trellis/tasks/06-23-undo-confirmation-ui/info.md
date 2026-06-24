# Undo Confirmation UI

## 执行前校验

产品实现目标：用确认弹窗展示撤回影响、风险、命令和恢复方式。

当前代码和功能是否实现：未实现。

差多少：缺少 modal、copy buttons、risk summary、stash pop guidance。

任务评估：中等风险。必须清楚告知产品不自动执行命令。

执行边界：弹窗中不放一键执行；只允许复制命令。

验收证据：UI 显示 stash 兜底、restore/clean/revert 命令、`git stash pop` 恢复说明。

