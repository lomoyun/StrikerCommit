# StrikerCommit V2.1 产品收敛与打磨 — 设计

## 1. 设计原则

1. 真实数据优先：Demo、加载失败和空数据必须是不同状态。
2. 单一事实来源：Git/SQLite/Agent Runtime 事实由 Rust 后端拥有；React 只拥有展示、选择和未保存草稿。
3. 确定性优先：核心审查与 Commit Plan 无 AI 也可工作，AI 只增强解释。
4. 兼容演进：保留内部 `overview/session/changes/agent` 标识和稳定 `start_chat` 五事件合同。
5. 人工决定可恢复：影响归因与提交的用户决定进入 SQLite；布局偏好留在前端。
6. 安全不扩权：V2.1 不引入自动 stage、commit、discard、delete 或写入型 Agent 工具。

## 2. 产品信息架构

用户可见一级导航为“概览 / 审查 / 提交准备 / 智能体”。内部路由仍为 `overview / session / changes / agent`。

- 概览：显示真实仓库状态、活动摘要、风险入口和可导航 Fact Chain。
- 审查：以 Session 为主要对象，按需查看 Turn、文件、Diff、证据和洞察；Task 只作为可选分组。
- 提交准备：围绕确定性 Commit Plan 处理文件、排除项、风险与可复制命令。
- 智能体：保留独立深度工作区；同一 Agent 也可作为其他视图中的上下文助手打开。

## 3. 状态与事实来源

| 数据 | 事实来源 | 前端职责 |
|---|---|---|
| Repository/branch/status/diff | Git via Rust | 加载状态、选择、展示 |
| Task/Session/Turn/file decision | SQLite via Rust | 分组、导航、编辑草稿 |
| Commit Plan 基础计划 | Rust 确定性服务 | 展示、人工调整、请求保存 |
| Evidence/Risk | 捕获事实和确定性派生 | 解释层级与交互 |
| Context Pack 保存项 | SQLite via Rust | 选择、排序、显式保存 |
| Curated Review/Undo Plan | 本地高级视图或派生结果 | localStorage/内存 |
| Agent Runtime/tool trace | Rust Runtime | 流式展示、历史和证据导航 |
| 面板尺寸/主题/折叠/当前选择 | Frontend preference | URL/localStorage |

## 4. 跨层数据流

### 4.1 仓库入口

`Open Project → repository hook → typed Tauri commands → Rust repository service → explicit UI state`。不得使用 Demo 代替失败结果；Demo 仅由浏览器预览或明确入口选择。

### 4.2 审查到提交准备

`Codex import → ReviewSessionSummary/Shell → selected Turn/File → deep detail/diff → deterministic Commit Plan → user adjustments → persistence`。`ReviewContext` 只保存坐标，不保存完整业务数据。

### 4.3 Agent 双形态

上下文助手和独立工作区共用一个 conversation/session owner、Runtime 和安全策略。旧 `start_chat` 保持兼容；富工具轨迹通过新增 Agent Run 合同暴露，避免破坏稳定五事件合同。工具参数和输出必须有界、可审计、可脱敏，且不暴露隐藏推理。

## 5. 子任务边界与依赖

1. P0 建立显式状态、术语和合同边界，是所有后续任务的前置。
2. P1 打通主闭环并确定 Commit Plan 运行时合同，依赖 P0。
3. P2 持久化 P1 已稳定的决定模型，依赖 P0/P1；不得先持久化未收敛草稿。
4. P3 建立双形态 Agent 和富运行轨迹，依赖 P0 的术语/状态与 P1 的审查导航，可与 P2 后半段并行研究但集成在 P2 后验收。
5. 最终任务只做跨子任务整合、验证、文档和必要修复，不引入新功能。

## 6. 兼容与迁移

- SQLite 迁移必须递增、幂等，并保留现有 task/review/chat 数据。
- 现有 `ChatRequest`、`ChatStreamEvent`、`start_chat`、`cancel_chat` 保持可用。
- 旧 UI 文件本轮不删除；必须标记为 legacy/不可达，并禁止新代码依赖。
- `localStorage` 中的 UI 偏好继续兼容；关键用户数据迁移后应提供一次性读取或明确降级策略。
- 中英文词典键结构保持对称。

## 7. 回滚与风险控制

- 每个子任务单独提交、验证和归档，不混入当前 Trellis 框架升级改动。
- 数据库迁移先加后用；新读取路径失败时不得损坏旧数据。
- 新 Agent Run API 与旧聊天 API 并存，允许界面按功能开关回退。
- 视觉方案后移；子任务不得以全面重写布局掩盖状态或合同问题。
