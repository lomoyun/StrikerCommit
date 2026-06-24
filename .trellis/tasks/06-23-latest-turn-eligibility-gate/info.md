# Latest Turn Eligibility Gate

## 执行前校验

产品实现目标：只允许最新 Turn 出现危险撤回入口。

当前代码和功能是否实现：未实现。

差多少：缺少 latest turn 判定、非最新提示、入口 gating。

任务评估：中等风险。这是 Undo 功能的安全底线。

执行边界：非最新 Turn 只能 Hide/Exclude，不生成 restore 命令。

验收证据：测试证明只有 timeline 栈顶 Turn eligible。

