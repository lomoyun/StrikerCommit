# Undo Soft State and Restore Guidance

## 执行前校验

产品实现目标：撤回方案生成后，在 UI 中软标记 Turn，不删除事实。

当前代码和功能是否实现：未实现。

差多少：没有 Undo planned / hidden from view / restored 标记。

任务评估：低到中风险。重点是 copy 不能暗示事实被删除。

执行边界：标记属于派生层；raw session 仍显示原 Turn。

验收证据：Turn 可显示灰掉/划线状态，同时可展开查看原始事实。

