# P2 执行计划

1. 研究现有 migrations、reserved JSON 与 review decision store，确定最小 schema。
2. 先更新 database/shared contracts，再实现幂等迁移和 store round-trip tests。
3. 增加 Task–Session、attribution、Commit Plan adjustment、Context Pack service 与 IPC。
4. 更新 Rust/TS 类型和 hooks，处理 loading/error/stale response。
5. 将 Branch Binding 和 Commit Plan 页面从 local/component state 接到后端事实来源。
6. 实现 Context Pack 显式保存/恢复；保留临时 pack 的本地行为。
7. 设计并验证旧 localStorage 数据迁移/降级提示。
8. 运行迁移、数据库、IPC、前端恢复测试以及完整 Rust/前端门禁。

## Risk / Rollback

- 迁移先添加字段/表，不删除旧列或旧 localStorage 数据。
- 每类持久化独立提交或清晰分段，出现问题可关闭新读取路径而不回滚数据库文件。
