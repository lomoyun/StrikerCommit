# P3 执行计划

1. 定义富 Agent Run/evidence trace 产品合同并更新 backend/shared spec。
2. 扩展 Runtime sink/持久化边界，保留旧五事件适配层和回归测试。
3. 实现 typed commands、TS types 和共享 `AgentConversation` owner。
4. 增加上下文助手容器，并让独立工作区复用同一 conversation state。
5. 接入 history list/detail/resume、scope summary、Context Pack 输入。
6. 展示 bounded tool activity、stop reason、usage 与 evidence navigation。
7. 覆盖 scope 切换、stale run、取消、无 Key、无上下文、未知工具、超限和错误恢复。
8. 运行 Agent Rust tests、shared contract 检查、前端 type/lint/build 和桌面 Agent Smoke。

## Risk / Rollback

- 新富 API 与旧聊天 API 并存；新 UI 可回退基础聊天适配层。
- Tool trace 持久化先做 bounded schema，不迁移或改变现有消息记录。
