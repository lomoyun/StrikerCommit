# V2.1 P3 Agent 双形态产品化

## Goal

将现有基础聊天界面升级为共享 Runtime 的上下文助手和独立智能体工作区，使用户能看到上下文范围、历史、只读工具轨迹和证据导航，同时保持旧聊天兼容与安全边界。

## Requirements

- 上下文助手可从概览、审查、提交准备打开；独立智能体工作区继续保留。
- 两种形态共享 conversation/session、历史、Runtime、取消和安全策略。
- 当前 Agent scope 明确显示 repository、review session、turn、file、proposal 与 Context Pack（存在时）。
- 支持列出、打开和继续聊天历史。
- 展示有界、可脱敏的只读 tool call/result、运行状态和 stop reason，不暴露隐藏推理。
- 结论和证据引用可导航回 Turn、File、Diff 或 Proposal。
- 现有 `start_chat` 五事件合同保持兼容；富轨迹使用新增 Agent Run 合同。
- 无 API Key 保持 Mock/local-first 降级；无上下文时只提供文本聊天和空工具集。

## Acceptance Criteria

- [ ] 上下文助手与独立工作区打开同一会话时消息和状态一致。
- [ ] 历史列表、会话恢复和继续对话可用，错误/空历史有恢复反馈。
- [ ] Agent scope 清楚显示，切换审查对象不会把旧 scope 静默用于新问题。
- [ ] Tool call/result、运行状态、取消和 stop reason 可审计且输出有界。
- [ ] 证据引用能导航回存在的审查对象；失效引用安全降级。
- [ ] 旧 `start_chat` 调用方和五事件测试保持通过。
- [ ] Mock、OpenAI-compatible、无上下文、取消、错误和工具限制测试通过。
- [ ] 不存在自动写入型 Git/文件工具。

## Dependencies

- 依赖 P0 的导航/状态合同和 P1 的 ReviewContext/证据导航；集成验收在 P2 后进行。

## Out of Scope

- 原生 Anthropic/Gemini adapter。
- 写入型工具、自动 commit/stage/delete。
- 团队共享聊天和云同步。
- 隐藏 chain-of-thought 展示。
