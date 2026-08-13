# StrikerCommit V2.1 产品收敛与打磨

## Goal

将 StrikerCommit 从功能丰富但层级分散的本地技术原型，收敛为清晰、可信、可恢复的 AI Coding 审查与提交准备闭环：打开真实仓库 → 导入开发活动 → 追溯 Session / Turn / File / Diff → 判断证据与风险 → 形成 Commit Plan → 用户确认执行。

V2.1 不增加新的大型产品面，而以降低认知负担、消除真假状态混淆、统一数据边界、强化关键闭环和提升可恢复性为目标。

## Target Users and Product Value

- 优先服务使用 Codex 的独立开发者和 AI 工程师；其他 Agent 先通过 Manual Review Session 兼容。
- 产品核心价值是连接 Agent 意图链与 Git 结果链，不替代 IDE、终端或完整 Git 客户端。
- 必须清楚区分事实、推断、人工决定、Proposal 和 Demo，不能把它们渲染成真实历史事实。

## Confirmed Current-State Facts

- 当前主工作台包含 Overview、Session、Changes、Agent 四个视图。
- Review Session、Turn、File Diff、Prompt/Tool Event、Fact Chain、Evidence Level、Commit Proposal 已进入主工作台。
- Agent 后端已有 provider-neutral runtime、OpenAI-compatible 工具协议、只读 ADW 工具和聊天持久化，前端仍是基础聊天界面。
- Demo 在浏览器预览或 live data 不存在时回退；顶部有 Demo 标记，但仓库加载失败没有独立产品状态。
- Task Timeline 与旧 Summary/Cleanup/Commit UI 已脱离当前主工作台，但相关代码和数据仍存在。
- Git Binding、Commit Proposal 调整、Context Pack、Curated Review、Undo Planned 等仍有部分仅保存在组件内存或 `localStorage`。
- 当前工作区的大量 Trellis 框架升级改动不属于 V2.1 产品实现范围。

## Requirements

### R1. P0 — 产品可信度与概念收敛

- 区分未选择项目、加载中、加载失败、空仓库、真实数据、显式 Demo 六类状态；Demo 不得静默替代失败状态。
- 一级导航的用户可见名称统一为“概览 / 审查 / 提交准备 / 智能体”；内部路由和类型标识继续使用 `overview / session / changes / agent`，避免无价值的内部重命名。
- Task 是可选的上层工作单元，可关联多个 Review Session；Session 是主要审查对象。
- V2.1 不恢复独立 Task Timeline 工作区；Task 通过审查列表中的分组、筛选和目标信息进入主流程。
- 统一 Task、Activity、Session、Review 的用户术语和对象边界。
- 统一 Commit Suggestion、Commit Plan、Commit Proposal 的职责与数据语义。
- Commit Plan 由本地确定性规则生成基础计划，输入至少包括来源 Turn、文件角色、Git 状态、Evidence Level、Risk 和用户文件决策。
- AI 只能提供解释、风险提示和可选拆分优化；AI 建议必须标记为推断，不能成为最终文件分组的唯一来源。
- 审计并标记脱离主工作台的旧界面和重复产品表面，阻止 V2.1 新代码继续依赖；本轮不删除这些旧 UI 文件。

### R2. P1 — 旗舰审查闭环

- 用户可从导入 Codex Session 连续完成 Turn、File、Diff、Evidence/Risk、Commit Proposal 审查。
- 跨视图切换保留 Session、Turn、File、Proposal 上下文。
- 默认突出主流程信息；Prompt Trace、Tool Event 和高级证据按需展开。
- Commit Proposal 成为提交准备主对象，展示来源、理由、置信度、证据、排除项和可复制命令。

### R3. P2 — 关键决策持久化

- 持久化可选的 Task–Session 关联，使一个开发目标能够组织多个 Review Session。
- 人工 Git/Branch 归因、Review File Decision、Commit Plan 调整在重启后可恢复。
- 用户明确“保存到 Context Pack”的内容进入核心持久化范围。
- Curated Review 继续作为本地高级视图；Undo Plan 保持可重新生成的派生结果。
- 布局、主题、语言、折叠和当前选中态继续作为本地 UI 偏好。
- 持久化关系必须区分事实、推断、人工指定和草稿。

### R4. P3 — Agent 产品化

- Agent 明确当前 Repository、Session、Turn、File 或 Proposal 上下文。
- Agent 同时提供上下文助手和独立工作区两种呈现形态；两者共享同一套 Runtime、会话历史、上下文和安全边界，不发展成两个独立产品。
- 上下文助手用于围绕当前审查对象快速解释；独立工作区用于长对话、历史恢复和深度分析。
- 支持聊天历史恢复、只读工具使用展示和证据来源说明。
- Agent 结论可导航回 Turn、File 或 Diff，Context Pack 可作为显式输入。
- Agent 不得自动执行 stage、commit、delete 或其他写入操作。

### R5. 基础交互质量与视觉后移

- V2.1 只完成支撑主流程所需的空、加载、错误、不可用和恢复反馈，不启动整体视觉改版。
- 中英文遵循同一概念模型，不暴露不必要的内部工程术语。
- 布局、密度、品牌视觉和动效的系统化重设计留作后续专项讨论与任务。

### R6. 任务组织

- 本任务是 V2.1 父任务，拥有产品目标、子任务地图和最终集成验收。
- P0–P3 拆为可独立规划、实现、验证和归档的子任务，按 P0 → P1 → P2 → P3 推进，最后设置独立集成验收子任务。
- 父任务不作为常规实现目标；代码工作由子任务承载。

## Acceptance Criteria

- [ ] AC1: 用户能明确判断真实数据、Demo、加载、错误、空仓库或未选择项目状态。
- [ ] AC2: 两步内导入最新 Codex Session 并进入可审查视图。
- [ ] AC3: 两步内从 File 追溯来源 Turn，并从 Turn 进入相关 Commit Proposal。
- [ ] AC4: 用户能区分事实、系统推断、人工指定和未执行 Proposal。
- [ ] AC5: Commit Plan 调整和关键归因关系在重启后恢复。
- [ ] AC6: Agent 显示上下文、工具使用和证据来源，并能导航回审查对象。
- [ ] AC7: 主流程不依赖不可达的旧 Timeline、Summary、Cleanup 或 Commit UI。
- [ ] AC8: 应用不自动执行 `git add`、`git commit`、文件删除或写入型 Agent 工具。
- [ ] AC9: 关键闭环通过类型检查、lint、构建、相关前端测试、Rust 测试和桌面 Smoke。
- [ ] AC10: 最终集成审查确认 P0–P3 没有冲突的术语、状态或持久化边界。

## Out of Scope

- 团队协作、账号、权限、云同步和组织分析。
- Release Timeline 和完整发布管理。
- Anthropic、Gemini 等 Provider 的原生网络适配器。
- 自动执行 commit、stage、discard 或 delete。
- 新增与核心闭环无关的大型工作区。
- 整体视觉改版、品牌升级、全面布局重构和动效专项。
- 将既有 Trellis 框架升级改动混入 V2.1 产品提交。
