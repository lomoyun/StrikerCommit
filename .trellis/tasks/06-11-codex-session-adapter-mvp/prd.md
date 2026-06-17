# Codex Session Adapter MVP

## 背景

当前 ADW 的 session/git 映射依赖用户手动 `Start Activity` 和 `Capture Snapshot`。这个流程能证明数据模型可行，但对真实使用不够自然：用户已经在 Codex 中完成开发会话，Dashboard 应该主动发现本机 Codex session，并把它和当前 Git 仓库关联起来。

## 目标

1. 从本机 Codex session 目录只读扫描当前项目相关会话。
2. 支持把最新 Codex session 导入为 Review Activity，复用现有 git snapshot / review session 展示链路。
3. 在 UI 上提供低负担入口，让用户不需要手工填写 session 信息。
4. 交付一份产品说明和使用说明，解释该能力如何对应 session 和 git 映射需求。

## 非目标

- 不读取或展示 Codex auth、密钥、token 等敏感配置。
- 不修改 Codex 的任何配置文件或 session 文件。
- 不实现完整 Codex transcript 回放。
- 不实现多 Agent 平台的统一适配层，本任务只做 Codex MVP。

## 用户故事

作为 ADW 用户，我打开一个 Git 项目后，希望 Dashboard 能从本机 Codex 历史里找到该项目的开发会话，并一键生成 Activity，让我继续查看本次会话对应的文件变更、风险和提交计划。

## 功能范围

### Backend

- 新增 Codex session 扫描模块：
  - 默认扫描 `%USERPROFILE%\.codex\sessions\**\*.jsonl`。
  - 只解析必要字段：session id、cwd/workspace root、时间、originator、model provider、cli version、turn count。
  - 按当前 repository path 过滤相关 session。
- 新增 Tauri command：
  - `list_codex_sessions(repository_path)`：列出当前仓库相关 Codex sessions。
  - `import_latest_codex_session(repository_path)`：导入最新相关 Codex session 为 Review Activity。
- 导入时复用现有 Git snapshot 和 Review Session 持久化。

### Frontend

- Activities 区域增加 Codex 导入入口。
- 打开项目后可查看 Codex session 可用状态。
- 点击导入后刷新 Activities，并选中新生成的 Activity。
- 保留现有手动 Activity 流程作为 fallback。

### Docs

- 新增 `docs/codex-session-adapter.md`：
  - 产品定位
  - 用户如何使用
  - 当前 MVP 能力边界
  - 后续演进方向

## 验收标准

- 当前项目存在 Codex session 时，UI 可以导入最新相关 session。
- 导入后的 Activity 能显示 git branch、base/head、文件列表和统计信息。
- 重复导入不会导致应用崩溃；若没有匹配 session，UI 给出明确状态。
- `npm run build` 通过。
- Rust 后端相关测试或 `cargo test --manifest-path src-tauri/Cargo.toml` 通过，若环境限制导致无法完整运行，需要明确说明。

## Delivery Notes

- 新增只读 Codex session scanner：扫描 `.codex/sessions/**/*.jsonl`，基于 `cwd` / `workspace_roots` 匹配当前 repository。
- 新增 Tauri commands：`list_codex_sessions` 和 `import_latest_codex_session`。
- Codex 导入复用 Review Session 持久化链路，写入 `agent_source = codex`，并捕获当前 Git snapshot。
- Activities 面板新增 `Codex` / `Manual` 两个入口；`Codex` 会导入最新匹配会话，失败时在面板内显示错误。
- 使用说明已写入 `docs/codex-session-adapter.md`。
- 当前限制：暂未做候选 session 列表和重复导入去重。
