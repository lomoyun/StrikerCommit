# TLL 与 StrikerCommit 任务工作台集成方案

日期：2026-09-10。状态：用户批准后已完成本轮集成与验收。以 Task 为主线组织目标、PRD、Plan、执行、审查和提交；本轮保留提交准备与命令复制，真实 Git 提交后续再接入。使用方式见 [TLL 任务工作台](tll-workbench.md)，验证范围见 [验收记录](../.trellis/tasks/09-10-tll-workbench-integration/check.md)。下文保留获批方案与范围。

## 产品目标与验收对象

将 StrikerCommit 从以开发会话为主要入口的审查工作台，扩展为以独立交付目标为入口的开发工作台。用户可以创建或打开一个 TLL Task，在同一任务中维护 PRD 和 Plan、继续 Agent 工作、记录检查点、审查关联变更、形成提交计划并交接工作。

一个 Task 对应一个可独立验收和结束的目标。一个 Task 可以包含多个执行会话、审查会话和 Agent 对话；实现、测试与满足原验收的修复属于 Plan 步骤。任务完成、验证通过、提交完成、推送完成保持独立状态。

本方案以两个仓库的当前工作区源码为依据。来源为 `E:/projects/Trellis_lite`（main，HEAD 466662a7，包含未提交变更）；目标为 `E:/projects/StrikerCommit`（lomoyun，HEAD 6177425，包含未提交的 Overview 和 Agent 实现）。旧 README 与已提交 HEAD 均不能单独代表当前功能。

## 功能映射

| TLL 当前能力 | 工作台中的使用方式 | 集成原则 |
| --- | --- | --- |
| Task 新建、读取、更新、开始、结束和五种状态 | 项目任务列表、状态筛选、任务详情与完成动作 | 完整保留稳定 ID、修订号、独立交付语义；不自动搬动旧任务 |
| Quick 与 Standard、PRD、Plan、显式 expand | 任务需求与计划编辑、原文预览、显式展开格式 | 保存 Markdown 原文和未知元数据；不建立第二套 Plan 存储 schema |
| 本机用户、TLL Session、任务绑定 | 显示当前操作者与工作会话，显式开始或继续任务 | 新窗口、设备和 worktree 创建新 UUID；身份不等于提交授权 |
| Checkpoint、Decision、Milestone、Block、Verify、Done | 任务活动记录、结果与验证证据详情 | 保存显式摘要、快照和来源；不存隐藏推理或自动复制原始聊天 |
| Handoff 与共享记录 | 任务交接卡：进展、下一步、阻塞、未验证项 | 跨设备靠用户执行的 Git 同步；不共享 `.tll/.local` |
| 有预算的 Context、项目说明与显式 Specs | 任务上下文预览，选择后交给内置 Agent 或复制给外部工具 | 默认 16 KiB 是 JSON UTF-8 字节；遗漏展示路径和版本，不能截断验收条件 |
| 原生 Plan/Goal 适配建议 | 导入已确认 Plan，展示宿主能力与执行边界 | 保留步骤 ID；不模拟宿主工具，不自动创建原生 Goal |
| 初始化、更新、平台入口、可选 Hooks | 项目设置中的 TLL 接入与变更预览 | 打开项目只读取；用户启用后写入；不把平台模板数量当实机兼容证明 |
| Legacy 读取、迁移、事务恢复 | 项目诊断中的迁移预览、冲突说明及指定事务恢复 | 不自动迁移 StrikerCommit 自己的开发管理目录；保留用户修改、附件与历史 |
| Revision、锁、原子写入、幂等事件 | 保存冲突、外部更新、失败重试和恢复反馈 | 所有写入复用 TLL 核心规则；陈旧 revision 拒绝覆盖 |
| Git policy 与受限自动提交 | 本轮保留提交准备和命令复制，授权管理与真实提交后续接入 | 不继承共享配置授权，不自动 push，不借检查点隐式触发 Git 写入 |

## 工作台入口与用户路径

项目打开后，新增“任务”主入口和共享任务选择器。任务详情包含“目标与计划”“活动与交接”“上下文”，并直接进入现有 Agent、Review 和 Commit Prep。现有 overview/session/changes/agent 路由继续可用，旧深链兼容；仓库概览仍可查看未关联任务的会话和变更。

默认路径：打开项目 → 选择或创建 Task → 阅读/编辑 PRD 与 Plan → 在任务上下文中执行或导入外部活动 → 记录结果和证据 → Review → Commit Plan → 明确结束或交接 Task。

任务选择必须贯穿跨视图导航。旧的 Session/Turn/File/Proposal 坐标仍负责定位证据，新增 Task 坐标负责限定目标。一个会话涉及多个任务时允许明确关联到 Turn 或文件范围；同分支、同目录或时间接近只能提供关联候选，不能自动建立事实归属。

## 数据归属与兼容

`.tll` 是 Task、PRD、Plan、Trace、交接记录和共享项目知识的唯一权威来源。工作台通过适配层读写同一份文件，使 CLI、外部编辑器和工作台能够交替使用。SQLite 不保存另一份可独立编辑的 TLL 正文。

现有 `adw.sqlite` 保留 Git 快照、Review Session、Agent Conversation/Run 等数据，并增加任务与本地审查/执行对象之间的关联。关联保存项目、Task ID、目标对象、可选 Turn/文件范围、来源、关联时版本与人工说明；缓存必须可失效和重建。

TLL Session 是本机执行身份与任务绑定；Review Session 是审查证据容器；Agent Conversation 是可持续对话；Agent Run 是一次执行。它们分别保留 ID，以显式关联连接。TLL 的跨人交接记录与 Agent 的执行委派也分别保存，必要时引用对方结果。

共享 Trace 不依赖另一台机器无法解析的 SQLite ID。可携带证据优先使用任务路径与 revision、Git hash、仓库相对文件路径、TLL event ID；本机对话/审查 ID 的关联留在本地，缺失源对象时显示不可用，不伪造完整跨设备审查恢复。

保留原 SQLite Task 与现有历史，不自动转换或删除。UI 区分旧任务与 TLL Task，只有显式迁移才转换。任务可以跨分支继续，Branch Cycle 仍是 Git 观察范围，不作为 Task 身份。

## 技术集成建议

采用 `React 任务界面 → Tauri 类型化接口 → TLL 适配进程 → @trellis-lite/core → .tll`。Rust 继续负责仓库边界、调用能力与本地关联数据；TLL Core 负责文件格式、修订检查、锁、事务、上下文和 Trace。TLL 运行组件是确定性存储适配器，不注册成工作 Agent。

优先复用当前 TypeScript/Node 核心，不另写 Rust 版本的 Markdown、revision 和事务规则。适配器提供版本化 JSON 请求/响应、固定操作清单、结构化参数、输出限制和超时。列表响应只投影任务摘要，正文与完整 Trace 按需读取；TLL 当前内部列表/Trace 读取仍可能加载完整文件，需用实际大任务夹具测量，不能把前端分页当作底层流式能力。

Node 不能运行在 Tauri WebView 内。开发阶段使用明确配置并校验版本的本机 Node；安装包必须带版本固定的运行组件或提供明确的缺失反馈，不能依赖开发机上的绝对路径、全局链接或另一个仓库。内置来源应记录当前源码文件哈希和上游 revision，并保留原 LICENSE、COPYRIGHT。

普通任务保存和检查点调用 Core API，避免直接调用 CLI checkpoint/handoff/finish 包装器：这些包装器在本机已有 policy 时会尝试自动提交。本轮桥接不暴露 autoCommit、policy grant/revoke 或任何 Git 写操作。项目初始化/更新/迁移走单独的可预览管理入口。

Agent 输入由“选定 Task 的 TLL Context + 显式选择的审查证据”组成，显示任务 revision、内容来源和遗漏项。TLL 的 16 KiB 预算只覆盖其输出，合并审查材料后需要额外的总预算。任务关联、文档保存、记录检查点等写入通过有界应用动作进行，不给模型一个任意 CLI/shell 入口；默认仍使用单一主 Agent。

## 实施顺序

1. 固定来源与桥接边界：建立版本清单、TLL 适配器和 Rust 调用层；在隔离项目中验证 quick/standard 读取、列表投影、Context 和错误传播。此步骤不改两个项目的用户历史。
2. 建立任务主入口：任务列表、详情、PRD/Plan 编辑、状态生命周期、用户与会话绑定；保留旧导航，加入 taskId 深链和外部修改刷新。
3. 接通执行与证据：关联 Agent 对话及 Review Session/Turn/文件；增加任务 Context 预览、检查点、验证记录、任务交接和显式完成。失败记录不能被显示为完成或验证通过。
4. 接通审查与提交准备：按 Task 范围审查文件、解释证据并形成 Proposal；未关联变更继续可见。解决与现有 P2 决策持久化的重叠，不建立两个不同的任务关联系统。
5. 补齐管理与交付：初始化/更新预览、可选平台入口、迁移诊断、指定事务恢复；验证既有 Git policy 不会被工作台记录动作触发；完成打包验证、CLI/桌面交替编辑与现有主流程回归。

以上是一个集成目标的实施步骤，不自动生成多 Agent 或复杂父子任务树。实施会扩展共享类型、Tauri 接口、本地关联存储、导航和打包配置；需要按此范围明确实施授权后落地。

## 验收标准

- 已有 `.tll` 项目不经迁移即可查看 quick/standard Task；无 `.tll` 时显示未启用，单纯打开项目不写入。
- CLI 创建的任务可在桌面编辑，桌面创建/更新的任务可由 CLI 继续；ID、未知元数据、正文、附件与既有 Trace 保持兼容。
- 外部修改后使用旧 revision 保存会返回冲突；重新读取并协调后可保存。重复检查点不产生重复事件，失败事务可解释并按规则恢复。
- 当前 Task 在任务、Agent、Review、Commit Prep 间保持一致；解除任务关联不会删除审查证据，旧深链和未归属会话仍可用。
- 一个 Task 可关联多个执行/审查会话；人工关联显示 Assigned；多个来源或局部范围不会被自动提升为已证明的归因。
- Context 保留完整内容或显式版本引用，不能截断验收条件；完整历史和附件不自动注入；UI 显示合并上下文的总预算。
- 跨 checkout 共享 Task/Trace 后可创建新的本机会话继续工作；不复制身份、授权、运行状态或 `.tll/.local`，不承诺尚未实现的跨设备原始审查证据同步。
- Task done、验证结果、记录已保存、Git commit、Git push 分别展示；当前范围未启用的执行动作不能由保存、结束或检查点间接触发。
- 完成前端类型/lint/构建、相关模型测试、Rust 测试、TLL 原有回归、打包 smoke，以及真实 Tauri 任务到提交准备的交互验收；Mock、Windows 和其他平台证据分别报告。

## 本轮证据与实施边界

已检查 TLL 的 README、docs/contracts.md、Core task/trace/session/context/transaction API、CLI JSON 合同及 autoCommit 入口；实际运行当前构建的只读 task list 和显式任务 context 成功，后者包含任务正文、项目说明和 Trace 摘要，并提示证据需要按引用读取。也已检查 StrikerCommit 的主导航、ReviewContext、旧 Task 存储、Agent 输入和 P2 持久化范围。未修改产品代码，未运行完整回归，未验证桌面集成。

两个产品选择均已确认：Task 为主线；真实 Git 提交后续接入。本轮不创建自动提交授权、不运行 Git 写操作、不改变用户已有 policy，也不迁移当前开发仓库的 `.trellis` 管理体系。

实施审核覆盖的新增对象为：任务主入口与共享导航上下文、TLL Node 运行组件及打包配置、类型化 Tauri 接口、SQLite 中的任务对象关联和必要迁移。依据本任务用户提供的 AGENTS 规则，修改共享契约、根配置/依赖、数据库或持久化需明确授权；本方案提交为这些改动的具体范围，不把产品方向选择解释为已经完成实施。
