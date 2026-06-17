# Codex Session Adapter

## 产品描述

Codex Session Adapter 用于把本机 Codex 开发会话接入 ADW Dashboard。它解决的是 session 和 git 的映射问题：用户在 Codex 里完成一次开发后，ADW 可以找到该项目对应的 Codex session，并把当前 Git 变更捕获成一个 Review Activity。

导入后的 Activity 会复用现有 Review Workspace：

- Activities：展示本次会话入口、文件数、增删行、状态。
- Review Files：按任务文件、相关文件、debug/temp 文件分组。
- Insight / Cleanup / Risk / Commit：继续基于当前 Git snapshot 做分析和提交计划。

## 用户如何使用

1. 在 Tauri 应用里点击 `Open Project`，选择一个 Git 项目目录。
2. 在左侧 `Activities` 面板点击 `Codex`。
3. ADW 会扫描本机 `.codex/sessions`，找到当前项目最新的 Codex session。
4. 导入成功后，左侧会出现新的 Activity，并自动选中展示。
5. 后续可以继续使用 `Capture Snapshot` 刷新当前 Git 变更。

如果没有匹配的 Codex session，Activities 面板会显示可恢复错误。此时仍可使用 `Manual` 创建手动 Activity。

## 当前 MVP 能力

- 只读扫描 `%USERPROFILE%\.codex\sessions\**\*.jsonl`。
- 只解析 session metadata、cwd/workspace_roots、originator、model provider、CLI version 和 turn count。
- 不读取 Codex `auth.json`。
- 不修改 Codex 配置或 session 文件。
- 导入的是最新匹配 session，暂不提供候选 session 列表选择。

## 当前限制

- Activity 标题暂时使用 `Codex <session-id>`，没有完整提取用户首条需求。
- 导入动作不会回放完整 Codex transcript。
- 重复点击 `Codex` 会再次导入最新 session；后续应增加 external session id 去重。

## 后续演进

- 展示可选择的 Codex session 列表。
- 从 `history.jsonl` 或 transcript 中提取安全的用户需求摘要作为 Activity title/prompt。
- 为 `agent_sessions` 增加 external session id，实现幂等导入。
- 接入更多 agent runtime，统一抽象为 `Agent Session Adapter`。
