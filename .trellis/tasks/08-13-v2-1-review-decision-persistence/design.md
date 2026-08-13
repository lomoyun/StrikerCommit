# P2 设计

## Ownership

SQLite/Rust 是核心决定的唯一事实来源。React 可保留未保存编辑状态，但保存成功后必须以服务端返回值更新。UI preference 不得写入业务表。

## Data Groups

1. Task–Session：可选一对多关系，必须支持无 Task Session。
2. Attribution override：人工分支归因及 evidence metadata。
3. Review decisions：复用现有 review file decision 存储并补齐 update/read contract。
4. Commit plan draft：保存 base plan version、人工调整和 updated_at；基础计划可重新生成，调整必须可重放或提示失配。
5. Context Pack：只保存显式创建/保存的 pack 和 bounded items，记录来源与质量。

最终表结构在子任务实施前结合现有 migration 和 reserved JSON 字段确定；优先复用已存在的 `commit_plan_json`/decision 表，避免无必要的新表。

## Migration And Compatibility

- 使用递增 schema version 和事务，迁移可重复检查。
- 读取旧 localStorage Branch Binding/Context Pack 时，只在用户确认或安全的一次性迁移路径中写入 SQLite；不得静默覆盖已有后端值。
- schema version 不匹配的 Commit Plan 调整应保留数据并提示重新生成，而不是错误应用到新 base plan。

## Contracts

所有新增命令使用 typed input/output、camelCase IPC、结构化 AppError。保存命令返回规范化后的完整实体，便于前端去除乐观状态歧义。
