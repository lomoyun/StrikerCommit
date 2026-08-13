# V2.1 最终集成与验收

## Goal

在 P0–P3 独立完成后验证 StrikerCommit V2.1 的完整产品闭环、跨层合同、数据迁移、Agent 安全和术语一致性，并只修复集成缺陷，不新增功能。

## Requirements

- 从真实仓库打开到 Commit Plan 命令复制完成端到端验收。
- 覆盖 Demo/Live/错误/空仓库、Codex import、跨视图导航、重启恢复和 Agent 双形态。
- 审计事实、Captured/Scanned/Assigned/Inferred/Known 与 Proposal 展示。
- 验证旧 UI 不被主流程依赖但文件仍保留。
- 验证旧数据库迁移、旧聊天 API 与当前关键功能无回归。
- 验证无自动 stage/commit/delete 和无写入型 Agent 工具。
- 更新 README、产品说明、验证记录和必要规范。

## Acceptance Criteria

- [ ] 父 PRD AC1–AC10 全部有对应证据或明确阻塞说明。
- [ ] P0–P3 子任务全部完成并归档后才启动本任务。
- [ ] 全部 repo-required checks 和桌面 Smoke 通过，或不可执行项有清楚原因。
- [ ] 数据迁移 round-trip、Agent 兼容和安全边界通过回归。
- [ ] `git diff --check` 通过，提交范围不含既有 Trellis 框架升级改动。
- [ ] 未引入新功能、整体视觉改版或旧 UI 删除。

## Dependencies

- 依赖 P0、P1、P2、P3 全部完成。

## Out of Scope

- 新产品需求、视觉改版、遗留 UI 删除和 Provider 扩展。
