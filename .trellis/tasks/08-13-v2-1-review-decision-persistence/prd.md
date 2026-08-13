# V2.1 P2 核心审查决策持久化

## Goal

让直接影响审查和提交结果的用户决定在应用重启后可靠恢复，同时保持事实、推断、人工指定、草稿和 UI 偏好的边界清晰。

## Requirements

- 一个 Task 可选关联多个 Review Session；Session 仍可不属于任何 Task。
- 持久化人工 Branch Binding，并保留 Assigned 语义，不伪装为 Git 历史。
- 继续持久化并正确恢复 Review File Decision。
- 持久化 P1 Commit Plan 的人工 include/exclude、message override 和必要版本信息。
- 只持久化用户明确保存的 Context Pack 与项目；不自动保存所有浏览上下文。
- Curated Review 保持本地高级视图，Undo Plan 保持派生结果，布局/折叠/选择继续属于 UI 偏好。
- 迁移幂等、可测试，不丢失现有 task/review/chat 数据。

## Acceptance Criteria

- [ ] Task–Session 关联支持创建、读取、修改、解除和无 Task 状态。
- [ ] Branch Binding、File Decision、Commit Plan 调整在重启后 round-trip 一致。
- [ ] Assigned/Inferred/Captured 等 evidence 语义在存储和 UI 往返后不丢失。
- [ ] 用户显式保存的 Context Pack 可恢复；未保存临时内容不会写入数据库。
- [ ] 旧数据库可幂等升级，重复启动不会重复或破坏数据。
- [ ] localStorage 旧关键数据有明确的一次性迁移或可解释降级策略。
- [ ] 数据库、service、IPC、hook 与恢复 Smoke 测试通过。

## Dependencies

- 依赖 P0 的术语/事实边界和 P1 的稳定 Commit Plan contract。

## Out of Scope

- Curated Review 与 Undo Plan 核心持久化。
- 云同步、多设备同步和协作冲突解决。
- Agent tool trace 持久化；由 P3 单独设计。
