# Journal - lomoyun (Part 1)

> AI development session journal
> Started: 2026-06-10

---



## Session 1: UI Redesign V2

**Date**: 2026-06-10
**Task**: UI Redesign V2
**Branch**: `feat-mdm-supplement-query`

### Summary

实现 Post-Agent Review Workspace V2：Activities、Review Workspace、Insight、Files Drawer、折叠 Terminal、Demo Mode、中文英文切换和 Dark/Light 主题；验证 lint/build/Rust tests 与静态预览 HTTP 200。

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `9093e52` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 2: UI Redesign V2 polish

**Date**: 2026-06-10
**Task**: UI Redesign V2 polish
**Branch**: `feat-mdm-supplement-query`

### Summary

根据 docs/ui1.png 优化 V2 工作台布局：新增 Activity Bar 和 Commit Rail，重构 Review Workspace、Insight tabs、Terminal 展开态，并调整暗色 IDE 视觉与中英文文案。

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `c33861f` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 3: Session Git Management

**Date**: 2026-06-10
**Task**: Session Git Management
**Branch**: `feat-mdm-supplement-query`

### Summary

顺序完成 session + git 管理任务：新增 ReviewSession 聚合模型和测试，将 V2 UI 绑定到 ReviewSession，加入文件级 Git 预览决策，并完成 session/git 持久化设计。

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `8980aac` | (see git log) |
| `84b442e` | (see git log) |
| `023af75` | (see git log) |
| `873bebe` | (see git log) |
| `7707720` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 4: Open Project Folder Picker

**Date**: 2026-06-11
**Task**: Open Project Folder Picker
**Branch**: `feat-mdm-supplement-query`

### Summary

Implemented native folder picker for Open Project, refreshed repository status from selected paths, added Tauri dialog permissions, and fixed desktop bundle icon configuration.

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `61d3560` | (see git log) |
| `b594e8d` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 5: Manual Activity Session Persistence

**Date**: 2026-06-11
**Task**: Manual Activity Session Persistence
**Branch**: `feat-mdm-supplement-query`

### Summary

Implemented manual Activity session persistence with SQLite v2 tables, Tauri session commands, typed frontend session wrappers, New Activity capture, persisted activity summaries, tests, and shared contract documentation.

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `826a9e0` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 6: Manual Activity Usage Flow

**Date**: 2026-06-11
**Task**: Manual Activity Usage Flow
**Branch**: `feat-mdm-supplement-query`

### Summary

Implemented the manual Activity user flow with Start Activity, Capture Snapshot, click-to-load persisted sessions, visible base/head mapping metadata, and a product usage guide.

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `c3b0b68` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 7: Persisted Activity Review Restore

**Date**: 2026-06-11
**Task**: Persisted Activity Review Restore
**Branch**: `feat-mdm-supplement-query`

### Summary

让历史 Activity 恢复其持久化 Git snapshot 到 Review Workspace，补充恢复逻辑测试、使用说明与验证。

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `a0d45f8` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 8: Session Progressive Loading V2

**Date**: 2026-06-22
**Task**: Session Progressive Loading V2
**Branch**: `lomoyun`

### Summary

顺序实现 Session Progressive Loading V2：点击优先加载 Diff 和 Turn 详情，后台预加载延迟且可废弃，增加文件筛选和缓存控制，补齐 skipped snapshot、空态、错误与 retry UI，并完成 Trellis 任务归档。

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `83989f6` | (see git log) |
| `9fbef08` | (see git log) |
| `3fcc603` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 9: Codex to Pi Knowledge Sync

**Date**: 2026-06-24
**Task**: Codex to Pi Knowledge Sync
**Branch**: `lomoyun`

### Summary

把 Codex 时期积累的项目知识桥接到 Pi：产出项目能力地图(project-capabilities)、Codex 特性架构(codex-features)、codex-to-pi 适配文档集(workflow-adaptation/platform-integration/runtime-migration/task-conventions/README 索引)。审查 Pi 扩展(index.ts)与 agent 定义(trellis-implement/check/research.md)，结论无需改动。完成 C2 交叉引用(contracts.md/codex-features.md)与 B3 workflow-state 校验，npm run lint 通过。

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `fa6e2e4` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 10: L10n zh UI English Residue

**Date**: 2026-06-24
**Task**: L10n zh UI English Residue
**Branch**: `lomoyun`

### Summary

消除 V2 工作区中文界面英文残留：建术语表 glossary.md（A/B/C 三档），补全 v2CopyZh 字典漏翻并新增 models.* 命名空间，把 11 个 model 文件的英文 UI 文案抽离到字典（逻辑/文案分离），5 个未接 i18n 组件接入 v2CopyZh，11 个已接 i18n 组件的硬编码英文替换走字典，并加 activityStatusLabel/riskLabelText/turnEventGroupTitle helper 处理 model 英文数据透传。零硬编码英文残留（A/C 档专名 + evidence label + 状态枚举保留）。typecheck/lint/test 全绿。

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `31aa223` | (see git log) |
| `2448436` | (see git log) |
| `dfda864` | (see git log) |
| `8e1c350` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 11: Visual Language Refactor (Layer 0-5)

**Date**: 2026-06-26
**Task**: visual-language-refactor-layer-{0-1,2-4,5} (3 tasks, all archived)
**Branch**: `lomoyun`

### Summary

按用户收到的一套视觉方向意见，把 ADW 从 SaaS Dashboard 重构为 Developer Evidence Workspace：深色明度分层、青绿=Agent / 琥珀=人工 / 珊瑚红=风险、Git 数据全 mono、Fact Chain 证据舞台、选中态去 accent 用 `--selected` 明度。五层渐进（Layer 0 调色板 → 1 语义重映射 → 2 去框+选中态 → 3 字体纪律 → 4 Fact Chain glow）+ 补三个缺口（顶栏状态带、文件分组语义色、text-red-400）。

### Main Changes

- `globals.css` + `tailwind.config.ts`：dark 四级明度（#0B0E14→#0F1320→#151A28→#1C235），新增 `--teal`/`--amber`/`--selected`，`--accent` 蓝→青绿。
- 语义重映射：assigned/manual/edited/proposal → amber；captured/Reviewing/turn 节点 → accent(teal)；diff 新增 → teal。
- 选中态：`bg-selected` 0→18 处，纵向 2px 青绿侧线，横向纯明度；卡片墙降密度。
- 顶栏：5 张 HeaderMetricCard → 连续 StatusItem 状态带。
- 文件分组：`groupTone`(core=teal/tests=绿/config+docs=amber/debug=珊瑚红/temp=灰)。
- Fact Chain：hover 关联链 glow + 三类瞬时 glow(Assigned 琥珀/新 Proposal 青绿/新 turn 青绿)。

### Git Commits

| Hash | Message |
|------|---------|
| `800f101` | fix(repository): decode garbled non-ASCII filenames (Layer 0 前置) |
| `7d17924` | feat(workspace): visual language refactor Layer 0-5 |
| `a1d1fd2`/`4f3e6bd`/`6792322`/`c6c5fe2` | chore(task): archive 4 visual tasks |

### Testing

- [OK] cargo test 39 passed（乱码 fixture）
- [OK] typecheck / lint / build 全绿

### Status

[OK] **Completed**（4 任务全 archived）

### Next Steps

- 未做：`tauri:dev` 实际肉眼验证视觉；`rounded-xl` 历史遗留超 8px spec；V2CommitRail/V2GitBoard 少量 Git 数据未 mono。


## Session 12: Agent Interaction Region + Self-built Harness

**Date**: 2026-06-26
**Task**: brainstorm-agent-interaction-region-and-self-built-harness
**Branch**: `lomoyun`

### Summary

在 ADW 三视图外加第四视图「智能体」，从头自建 LLM 对话 harness（不用 LangChain 类框架）。MVP 纯对话骨架，验证 harness 四组件：LlmStreamer trait + Conversation 状态 + 流式累加 + CancellationToken。技术决策：流式用 `tauri::ipc::Channel<T>`（官方推荐，非 emit/listen）；LLM 用 `async-openai`（OpenAI 兼容端点，无 key 降级 MockStreamer）；历史落 SQLite v6；PR1.5 修复实时流中取消（start_chat spawn task + 立即返回 gen_id）。

研究：`.trellis/tasks/06-26-brainstorm-.../research/tauri-llm-streaming-harness.md`。

### Main Changes

- 后端 `src-tauri/src/chat/`：types/provider(含 MockStreamer/OpenAiStreamer)/service/commands + tests；`LlmStreamer` async trait 与现有同步 SummaryProvider/CommitProvider 并存。
- `storage/chat_store.rs` + migration v6：chat_sessions/chat_messages 持久化。
- `ChatOutcome`(Done/Canceled{partial}/Error) 精确持久化（Error 即使先收 deltas 也跳过）。
- 前端 `src/features/agent/`：AgentView + useChat + chat.ts wrapper + 浏览器预览 mock 降级。
- nav 加「智能体」(glossary B 档)；reviewContextModel/V2TopBar/V2Workbench 接第四视图。
- spec：contracts.md 加 Chat 模型；backend/chat-harness.md 指南。

### Git Commits

| Hash | Message |
|------|---------|
| `f8b8c33` | feat(chat): self-built LLM harness（PR1+3+4+1.5 后端） |
| `2624458` | feat(agent): fourth workspace view + useChat（PR2 前端） |
| `f9e6575` | chore(task): record brainstorm + research |

### Testing

- [OK] cargo test 64 passed（39 旧 + 25 新 chat 测试）
- [OK] typecheck / lint / build 全绿

### Status

[OK] **Completed**（PR1-4 + PR1.5 全落地并 commit；任务待 finish/archive）

### Next Steps

- 未做：`tauri:dev` 端到端验证（设 `ADW_LLM_API_KEY` 走真 LLM，不设走 mock）；流式/停止/历史持久化手动验证。
- 后续：工具循环（agent 调 ADW 能力）、自主操作、Claude 原生 API（选了 async-openai，锁 OpenAI schema）。


## Session 11: 完成智能体模型与P0工具循环

**Date**: 2026-07-20
**Task**: 完成智能体模型与P0工具循环
**Branch**: `lomoyun`

### Summary

完成 provider-neutral 模型与 P0 Mock Loop，补齐工具参数和输出预算校验及取消测试；整理 Rust 格式、Pi 配置与协作说明。

### Main Changes

(Add details)

### Git Commits

| Hash | Message |
|------|---------|
| `c6fb3c1` | (see git log) |
| `dedd018` | (see git log) |
| `06afdf3` | (see git log) |

### Testing

- [OK] (Add test results)

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 12: 统一 Agent Runtime 生产集成

**Date**: 2026-07-27
**Task**: 统一 Agent Runtime 生产集成
**Branch**: `lomoyun`

### Summary

按依赖顺序完成异步 Runtime、OpenAI 工具协议、五项只读 ADW 工具和 start_chat 生产入口集成；保持 IPC、取消、持久化与 Mock 回退兼容，并通过 101 项 Rust 测试、Clippy、前端 lint/typecheck/build。

### Main Changes

- Detailed change bullets were not supplied; see the summary above.

### Git Commits

| Hash | Message |
|------|---------|
| `392171b` | (see git log) |
| `12cc46a` | (see git log) |
| `0addbd0` | (see git log) |
| `c0b83b5` | (see git log) |

### Testing

- Validation was not recorded for this session.

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 13: 完成 V2.1 P0 产品可信度与概念基础

**Date**: 2026-08-13
**Task**: 完成 V2.1 P0 产品可信度与概念基础
**Branch**: `lomoyun`

### Summary

完成 V2.1 任务规划与 P0 可信工作台打磨：建立六态入口、统一导航与提交术语、支持可选 Task 分组、隔离 legacy UI，并通过类型检查、lint、测试、构建与 Smoke 验证。

### Main Changes

- Detailed change bullets were not supplied; see the summary above.

### Git Commits

| Hash | Message |
|------|---------|
| `4a41e88` | (see git log) |
| `212571f` | (see git log) |

### Testing

- Validation was not recorded for this session.

### Status

[OK] **Completed**

### Next Steps

- None - task complete


## Session 14: 完成 V2.1 旗舰审查与提交闭环

**Date**: 2026-08-17
**Task**: 完成 V2.1 旗舰审查与提交闭环
**Branch**: `lomoyun`

### Summary

实现 Rust 确定性 Commit Plan、空态 Codex 导入、跨视图审查闭环与完整验证

### Git Commits

| Hash | Message |
|------|---------|
| `0da2e84` | (see git log) |
| `0e7a34b` | (see git log) |

### Status

[OK] **Completed**
