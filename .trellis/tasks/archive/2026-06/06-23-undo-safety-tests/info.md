# Undo Safety Tests

## 执行前校验

产品实现目标：为 latest Turn Undo Plan 建立模型级安全测试。

当前代码和功能是否实现：未实现。

差多少：没有 eligibility、impact audit、command generator 的测试。

任务评估：低风险，高价值；应和模型实现同步推进。

执行边界：优先纯函数测试，不依赖真实 Git destructive operation。

验收证据：测试覆盖 latest/non-latest、safe/block、path quoting、untracked cleanup、committed HEAD。

