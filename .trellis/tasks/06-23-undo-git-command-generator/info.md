# Undo Git Command Generator

## 执行前校验

产品实现目标：为安全的最新 Turn 生成 Git 原生命令序列。

当前代码和功能是否实现：未实现。只有 Commit Proposal 命令复制。

差多少：缺少 stash、restore、clean、revert/reset 命令生成和路径 quoting。

任务评估：中等风险。命令必须保守、可读、可复制。

执行边界：只生成命令，不执行；默认推荐 revert 而不是 reset。

验收证据：测试覆盖 modified/added/deleted/untracked/committed HEAD 场景。

