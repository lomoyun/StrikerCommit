# P0 执行计划

1. 为 repository/workbench 六态增加纯类型和派生函数测试。
2. 重构 App 数据选择，移除桌面失败时的隐式 Demo 回退。
3. 增加未选择、加载、错误、空仓库与显式 Demo Shell；连接打开项目、重试和进入 Demo 动作。
4. 更新一级导航和中英文词典，保持内部路由兼容。
5. 收敛 Task/Session 与 Commit 术语，更新模型/规范引用。
6. 生成 legacy UI 清单并增加禁止新依赖的轻量检查；不删除文件。
7. 运行定向测试、`npm run typecheck`、`npm run lint`、`npm run build`、`git diff --check`。

## Execution Result

- [x] 六态派生模型与回归测试。
- [x] 桌面错误不回退 Demo，并区分 Tauri runtime 与 health 调用结果。
- [x] 四个导航展示名更新，内部 view id 保持不变。
- [x] Session 可选 Task 分组与未分组表达。
- [x] Commit 术语、规范和用户文案收敛。
- [x] legacy 清单和活动入口依赖检查。
- [x] 类型、lint、模型、性能、构建和浏览器 Smoke 通过。

## Risk / Rollback

- 风险集中在 App 初始加载和 browser preview；保留显式 Demo 路径作为回滚点。
- 导航只改展示文案，不改内部枚举，出现回归时可单独回滚词典改动。
