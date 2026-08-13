# P3 设计

## Shared Conversation Owner

建立单一 `AgentConversation` 状态 owner/hook，管理 active chat session、messages、run state、scope、history 和 cancel。上下文助手与独立工作区只提供不同布局，不各自创建聊天状态。

## Compatibility API

保留现有 `start_chat/cancel_chat/list_chat_sessions/get_chat_session` 和五种 `ChatStreamEvent`。新增富 Agent Run API/contract，承载 run id、status、bounded tool activity、evidence reference、usage 和 terminal reason。新 API 复用现有 provider-neutral Runtime，不复制 Agent Loop。

具体命令可以采用新 `start_agent_run` 流式合同或 run trace 查询合同；实施前以最小兼容面为准，必须保证旧命令不改变语义。

## Persistence

聊天消息继续使用现有 chat session 存储。富 run/tool trace 仅保存产品展示所需的 bounded metadata，禁止保存凭证、原始不受限工具输出和隐藏推理。错误运行的保留策略必须显式并有测试。

## Scope And Navigation

Scope 由应用选中状态构建，不接受模型自行扩大 repository/session/turn 范围。EvidenceReference 使用稳定对象 id/path 和 ReviewContext 目标；恢复时校验目标是否存在。

## Safety

ToolRegistry 只暴露 scope 允许的五个只读 ADW 工具。所有 tool argument、timeout、output budget、redaction 和 cancellation 规则继续由 Rust Runtime 执行。
