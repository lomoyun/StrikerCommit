# StrikerCommit V2.1 产品收敛与打磨 — 执行计划

## 执行顺序

### 1. P0 产品可信度与概念基础

- 完成显式 repository/workbench 状态模型与状态 UI。
- 统一一级导航、产品术语和 Commit 概念。
- 建立 Task 可选分组、Session 主审查对象的交互边界。
- 形成 legacy UI 清单并隔离新依赖，不删除文件。
- 通过 P0 定向测试、类型检查、lint、build 和状态 Smoke 后归档。

### 2. P1 旗舰审查与提交闭环

- 打通 Codex import → Session → Turn/File/Diff → Evidence/Risk → Commit Proposal。
- 保留跨视图 ReviewContext，完成键盘/空态/失败态与恢复入口。
- 将确定性 Commit Plan 的业务规则收敛到后端服务和共享合同。
- 保留 AI 作为可选增强，所有 AI 建议标记为 inferred。
- 验证核心闭环并归档。

### 3. P2 核心审查决策持久化

- 设计并实现幂等 SQLite 迁移。
- 持久化 Task–Session、人工归因、文件决策、Commit Plan 调整和显式 Context Pack 保存项。
- 增加 typed IPC、Rust/TS 合同、round-trip 测试和重启恢复 Smoke。
- 保持 Curated Review、Undo Plan 与布局偏好在既定非核心边界。

### 4. P3 Agent 双形态产品化

- 引入共享 conversation owner，供上下文助手和独立工作区复用。
- 保留旧聊天 API，新增富 Agent Run/trace 合同与持久化边界。
- 接入历史恢复、上下文范围、只读工具轨迹、证据导航和 Context Pack 输入。
- 验证取消、错误、Mock、无上下文、长输出和安全边界。

### 5. 最终集成与验收

- 运行跨子任务旗舰流程和迁移回归。
- 审计中英文术语、事实/推断/人工/Proposal 标签、Demo/Live 状态。
- 验证无自动 stage/commit/delete 与无写入型 Agent 工具。
- 更新 README/产品说明与验证记录；只提交 V2.1 范围文件。

## 通用验证命令

```powershell
npm run typecheck
npm run lint
npm run build
npm run test:review-session
npm run test:session-perf
npm run smoke:session
cargo fmt --manifest-path src-tauri\Cargo.toml -- --check
cargo test --manifest-path src-tauri\Cargo.toml
git diff --check
```

子任务可先运行更小的定向测试，但归档前必须运行与改动层级匹配的门禁。桌面 Smoke 无法执行时必须记录原因，不得宣称完整通过。

## 启动与提交规则

- 父任务不执行 `task.py start`；每次只启动下一个可独立验收的子任务。
- 子任务启动前必须完成其 PRD、design.md、implement.md 审查。
- 每个子任务独立提交，Commit 格式遵循仓库规则；不得夹带现有 Trellis 升级改动。
- 最终集成任务在 P0–P3 全部归档后启动。
