# TLL 任务工作台

StrikerCommit 现在以独立交付目标为入口：Task → PRD / Plan → Agent 与过程记录 → 审查 → 提交准备。一个 Task 可明确关联多个审查会话与 Agent 对话。任务完成与测试通过、Git 提交、推送分别处理。

## 使用

1. 在桌面应用打开项目，进入“任务”。干净仓库也能进入工作台。浏览器 Demo 不读写本机任务。
2. 已有 `.tll` 直接读取；新项目在“项目设置”中填写本机使用者，选择需要的平台，预览并确认初始化。打开项目本身不会初始化 TLL。
3. 创建 Quick 或 Standard 任务，编辑 Markdown PRD / Plan。导入 Plan 保留原文与步骤 ID。Quick 可显式展开，附件与历史保持兼容。
4. “开始 / 继续任务”为当前窗口创建本机工作会话。“活动与交接”记录检查点、决策、里程碑、阻塞、验证结果、交接或完成目标。记录的验证结果是报告证据，保存记录不执行测试。
5. “关联证据”将选中的审查会话、Turn 或文件明确关联到 Task，并填写理由。Task 中的审查与提交准备只包含明确关联范围；一个来源会话一次显示。解除关联保留原始证据。清除顶部任务选择可查看整个仓库。
6. Agent 页点击“预览并关联当前对话”，检查上下文后再发送消息。可选择附带此前挑选的审查材料。上下文与来源有版本引用；版本变化必须重新预览。关联本身不会启动 Agent。

共享任务选择在 Tasks、Overview、Review、Commit Prep、Agent 间保留；`taskId` 深链兼容原有 `sessionId`、`turnId`、`filePath`、`commitProposalId` 坐标。Overview 保留仓库全貌。审查侧栏的来源分析仍保留完整来源会话上下文，不能被解释为对 Task 的独立归因证明。

## 存储与冲突

- `.tll` 是任务正文、元数据、Trace 与共享交接的唯一权威来源。桌面与 TLL Core / CLI 使用相同格式和 revision 规则。
- SQLite 增加第 9 版 `tll_task_links`，只保存 Task 与本地证据的显式关联、来源修订号和说明。旧 SQLite Task 与所有历史保留。
- 保存要求原 revision。外部更新返回冲突，编辑草稿在当前工作台会话中保留；刷新、协调差异后再保存。切回应用窗口会刷新磁盘版本。关闭应用前应保存草稿。
- TLL Session 与 Review Session、Agent Conversation / Run 分别保留身份。新窗口创建新的 TLL Session。跨设备通过用户自己的 Git 同步共享 `.tll`，不复制 `.tll/.local`；本地 SQLite 审查证据不会随 Task 自动同步。
- Context 默认上限为 16 KiB（紧凑 JSON 的 UTF-8 字节）。正文完整装入或明确给出路径与版本；附件和完整 Trace 不自动注入。Task Context 可按版本读取省略文件。Agent 中 Task、明确选择的审查材料及消息合计上限 32 KiB，超过即拒绝发送。

## 项目维护

项目设置支持初始化 / 更新预览、可选平台入口与 Hooks、Legacy 内容迁移、显式 `.trellis` 目录迁移，以及指定事务检查与恢复 / 回滚。预览后的外部修改会使预览失效。迁移需要用户确认相关 Agent 已停止；应用不会自动迁移自己的开发管理目录。

平台入口保留 TLL 的模板。Hooks 仍依赖宿主授权与宿主环境中的 `tll` 命令；安装入口不代表所有宿主均已实机验证。Plan / Goal 区展示 TLL 的宿主建议，不模拟宿主工具或自动建立原生 Goal。

## 构建与验证

使用 Node **22.20.0** 执行 `npm ci`，然后 `npm run tauri:build`。`npm run build:tll` 校验 vendored 源码哈希，生成 `src-tauri/resources/tll`：Node、bridge、来源清单与许可证。安装包不依赖 `E:/projects/Trellis_lite` 或全局 `tll`。运行组件按构建机器 OS / 架构打包，禁止用另一个架构的 Node 冒充目标运行时。

检查命令：`npm run lint`、`npm run typecheck`、`npm run test:tll`、`npm run test:review-session`、`npm run test:agent-workspace`、`cargo test --manifest-path src-tauri/Cargo.toml --lib`。

`npm run smoke:tll:native` 自动构建独立标识的隐藏 Tauri 实例，再用隔离 Git 项目进行 WebView2 / IPC 交互验证，输出保存在 `.tmp/tll-native-smoke`。它使用本地 Mock 模型，清除测试子进程的模型配置；命令复制通过 clipboard spy 检查，不覆盖用户剪贴板。测试脚本验证应用标识，不能指向用户正在使用的正常构建。

本轮不暴露 Git 自动提交、policy 授权或 push API。提交准备继续生成建议与可复制命令。桥接直接调用 Core 的 checkpoint，已有本机 policy 也不会触发 CLI 自动提交包装器。
