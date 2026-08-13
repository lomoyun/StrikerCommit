# 最终集成执行计划

1. 确认 P0–P3 已归档并读取各自验证证据。
2. 建立父 AC1–AC10 验收矩阵。
3. 运行 typecheck、lint、build、前端模型/性能测试、Rust fmt/test 和 diff check。
4. 执行真实桌面旗舰流程、重启恢复、Agent 双形态与安全 Smoke。
5. 修复仅由跨任务集成暴露的缺陷并重跑相关门禁。
6. 审计文案、Evidence、Demo/Live 和 Proposal 语义。
7. 更新 README、产品/架构说明、验证记录和 Trellis specs。
8. 核对 staged files，排除现有 Trellis 框架升级改动，再完成提交与父任务收尾。

## Rollback

集成缺陷优先回退到最近子任务的兼容路径；不得用大范围重构解决。数据库问题使用读取回退或关闭新路径，不删除用户数据。
