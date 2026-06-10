# brainstorm: docs需求制定开发任务

## Goal

基于 `docs/` 下的产品愿景、PRD、MVP、架构和 UI 文档，制定 AI Development Workspace（ADW）的第一阶段开发任务。第一阶段目标是证明 Task Driven Git 可行，交付一个本地优先的桌面 MVP，覆盖任务时间线、Git Diff、AI 摘要、工作区清理和智能提交建议的核心闭环。

## What I Already Know

* 产品定位：面向 Claude Code、Codex、Cursor、OpenHands 等 AI Agent 编程场景的开发活动管理平台。
* 核心价值：从 File / Diff / Commit 升级到 Task / Diff / Impact / Cleanup / Commit / Release。
* 目标用户：AI Agent 编程用户、独立开发者、AI 工程师。
* 核心痛点：不知道 AI 改了什么、不知道哪些文件应提交或删除、Commit 质量差、无法追踪任务历史。
* Phase 1 MVP：Timeline、Diff、AI Summary、Cleanup、Commit Suggestion。
* 技术栈方向：React + TypeScript + Tailwind + shadcn/ui、Tauri、Rust Core、SQLite、AI Provider Layer。
* 非功能要求：本地优先、跨平台 Windows/macOS/Linux、10000+ 文件项目 Diff 分析小于 3 秒。
* UI 风格：现代 IDE + AI Workspace，参考 IntelliJ IDEA、GitKraken、Linear、Cursor。
* 当前仓库状态：项目基本为空，`package.json` 仅为 `{}`，`src/` 暂无实现文件。

## Assumptions

* MVP 优先做单仓库本地工作区，不做团队协作和云同步。
* Phase 1 以 Git 工作区状态为主要数据源，Task Timeline 可以先支持手动创建/归档任务，后续再接入 Agent hook 自动采集。
* AI Summary 和 Commit Suggestion 先通过可配置 Provider 接口实现，允许无 key 时降级为规则摘要。
* Smart Commit Center 在 MVP 阶段只生成建议和可编辑预览，不执行真实 `git commit`。
* Impact Analysis、Task Boundary Detection、Agent 深度集成、Release Timeline 作为 Phase 2+ 能力，不进入第一阶段核心交付。

## Requirements

### R1. 项目基础骨架

* 初始化 Tauri + React + TypeScript 应用。
* 配置 Tailwind、基础 shadcn/ui 组件体系、lint/typecheck/build 脚本。
* 建立 Rust Core 与前端调用边界，保留后续 Git、SQLite、AI Provider 扩展空间。

### R2. Workspace / Repository 接入

* 支持选择或打开本地 Git 仓库。
* 读取当前分支、工作区状态、文件变更列表。
* 对非 Git 目录、无权限目录、超大仓库扫描失败给出可理解错误。

### R3. Task Timeline

* 支持创建、查看、归档本地 Task。
* 每个 Task 记录时间、状态、摘要、关联变更快照。
* Timeline 侧栏展示任务历史和当前任务状态。

### R4. Change Explorer / Diff Viewer

* 展示 Modified / Added / Deleted / Untracked 分类。
* 支持文件级 diff 查看，MVP 至少支持文本 diff。
* 支持 Side-by-side 或 Inline 中至少一种视图，另一种可作为后续增强。

### R5. AI Summary

* 对当前 Task 或当前工作区变更生成摘要。
* 摘要包含：主要改动、可能影响、建议验证点。
* AI Provider 不可用时，提供基于文件状态和 diff 统计的本地规则摘要。

### R6. Workspace Cleanup

* 识别候选清理项：debug 文件、临时文件、cache、log、构建产物、未跟踪文件。
* 对每个候选项给出建议动作：Commit / Review / Delete / Ignore。
* MVP 中 Delete 动作必须显式确认；默认不自动删除。

### R7. Smart Commit Center

* 基于变更内容生成 commit type、commit message、拆分建议和预览。
* 支持用户编辑 commit message。
* MVP 阶段不执行真实 `git commit`，只提供建议和可编辑预览。

### R8. MVP 主界面

* 第一屏直接进入工作区应用，不做营销落地页。
* 布局包含：顶部状态栏、左侧 Timeline/Branch/Commit 区、中间 Diff Viewer/Changes、右侧 Project Map/AI Insight、底部 Terminal/Summary/Cleanup/Commit/Risk 面板。
* UI 密度接近 IDE，强调可扫描、可比较、可重复操作。

## Acceptance Criteria

* [ ] 用户可以打开一个本地 Git 仓库并看到当前分支与变更列表。
* [ ] 用户可以创建一个 Task，并在 Timeline 中看到该 Task。
* [ ] 用户可以点击变更文件查看 diff。
* [ ] 用户可以生成当前变更摘要；AI 不可用时仍能得到本地规则摘要。
* [ ] 用户可以看到 Cleanup 候选项及 Commit / Review / Delete / Ignore 建议。
* [ ] 用户可以得到 commit type 和 commit message 建议，并可编辑预览。
* [ ] 10000+ 文件项目的基础变更扫描目标小于 3 秒，若未达成需记录性能基线和瓶颈。
* [ ] Windows/macOS/Linux 架构上没有硬编码单平台路径假设。

## Definition of Done

* 代码实现覆盖 MVP 闭环：打开仓库 -> 创建任务 -> 查看变更 -> 摘要 -> 清理建议 -> commit 建议。
* 关键 Rust Core API 有单元测试或集成测试。
* 前端关键状态和空态/错误态可手动验证。
* `lint`、`typecheck`、`build` 或项目等价命令可执行并记录结果。
* 需求变化和重要技术决策同步到 Trellis 任务文档。

## Proposed Development Tasks

### Milestone 0. 产品与技术基线

1. 初始化 Tauri + React + TypeScript + Tailwind 项目骨架。
2. 建立基础窗口、状态栏、三栏布局和底部面板框架。
3. 定义前后端 IPC 数据契约：Repository、Task、Change、Diff、Summary、CleanupSuggestion、CommitSuggestion。

### Milestone 1. Git 工作区读取

1. Rust Core 接入 Git 库，读取仓库元信息、分支和工作区状态。
2. 实现变更分类：Modified / Added / Deleted / Untracked。
3. 实现文本 diff 获取和基础性能基线记录。
4. 前端实现 Change Explorer 和 Diff Viewer。

### Milestone 2. Task Timeline

1. 引入 SQLite 本地存储。
2. 实现 Task CRUD：创建、更新状态、归档、列表。
3. 实现 Task Snapshot：关联当前 prompt/summary/change stats/diff refs 的最小结构。
4. 前端实现 Timeline 交互和任务详情。

### Milestone 3. AI Summary

1. 定义 AI Provider 抽象和本地配置入口。
2. 实现规则摘要 fallback。
3. 实现基于 diff 和文件变更的 AI Summary 生成。
4. 前端实现 Summary 面板、loading、错误和无 key 降级状态。

### Milestone 4. Workspace Cleanup

1. 定义清理规则：debug/temp/cache/log/build artifacts/untracked。
2. 实现 Cleanup Analysis API。
3. 前端实现 Cleanup Panel，支持 Commit / Review / Delete / Ignore 分类展示。
4. 对 Delete 动作添加二次确认和路径边界保护。

### Milestone 5. Smart Commit Center

1. 实现 commit type 和 message 建议规则。
2. 可选接入 AI 优化 commit message。
3. 实现 Commit Preview 和用户编辑。
4. 明确不执行真实 commit；真实提交能力留到后续阶段，并必须单独设计确认和失败恢复。

### Milestone 6. 集成验证与打磨

1. 打通端到端 MVP 流程。
2. 在一个真实或 fixture Git 仓库上做 smoke test。
3. 补齐错误态、空态、加载态和性能日志。
4. 整理 README / 使用说明 / 已知限制。

## Out of Scope

* Claude Code / Codex / Cursor / OpenHands 深度自动采集集成。
* 自动 Task Boundary Detection 的高级算法。
* 完整 Impact Analysis 调用链分析。
* Release Timeline。
* 团队协作、云同步、权限系统。
* 多仓库聚合工作区。
* Smart Commit Center 真实执行 `git commit`。

## Technical Notes

* 需求来源：
  * `docs/AI Development Workspace Overview.docx`
  * `docs/MVP Plan.docx`
  * `docs/PRD V1.docx`
  * `docs/Product Vision.docx`
  * `docs/System Architecture.docx`
  * `docs/UI Design Layout.docx`
* 当前仓库尚未形成应用结构，第一批任务需要包含工程初始化。
* 已按需求建立开发规范：
  * `.trellis/spec/backend/index.md`
  * `.trellis/spec/frontend/index.md`
  * `.trellis/spec/shared/index.md`
* 开始编码前需读取 backend、frontend、shared 对应规范，并按 Trellis 流程进入实现。

## Decision (ADR-lite)

**Context**: Smart Commit Center 可以只生成建议，也可以在 MVP 中执行真实 `git commit`。真实提交会引入 staged 文件选择、失败恢复、冲突状态、用户确认和仓库安全边界，显著增加第一阶段风险。

**Decision**: MVP 阶段只实现 commit type、commit message、拆分建议和可编辑 Commit Preview，不执行真实 `git commit`。

**Consequences**: 第一阶段更容易打通 Task -> Diff -> Summary -> Cleanup -> Commit Preview 闭环；真实提交能力留到后续独立任务实现，并复用已有预览 UI 和后端建议模型。

## Child Task Plan

1. `mvp-project-shell`: 初始化 Tauri + React + TypeScript + Tailwind + shadcn/ui，建立基础工作台布局和 IPC 类型边界。
2. `mvp-repository-diff`: 实现 Git 仓库打开、分支/状态读取、变更分类、文本 diff、Change Explorer 和 Diff Viewer。
3. `mvp-task-timeline`: 引入 SQLite，实现 Task CRUD、Task Snapshot、Timeline 面板。
4. `mvp-summary-panel`: 实现 AI Provider 抽象、本地规则 fallback、Summary 面板。
5. `mvp-cleanup-panel`: 实现 Cleanup 规则分析、Commit/Review/Delete/Ignore 建议、Delete 二次确认 UI，不自动删除。
6. `mvp-commit-center`: 实现 commit type/message/拆分建议、可编辑 Commit Preview，不执行真实 commit。
7. `mvp-integration-hardening`: 打通完整流程，补空态/错误态/loading，跑 lint/typecheck/build，记录性能基线和 README/已知限制。
