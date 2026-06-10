# MVP Task Timeline

## Goal

实现本地 Task Timeline，让用户可以创建、查看、归档任务，并保存当前任务的最小快照。

## Dependencies

* 依赖 `06-10-mvp-project-shell`。
* 可与 `06-10-mvp-repository-diff` 集成以保存仓库状态快照。
* 必须读取 backend database、frontend state、shared contracts spec。

## Requirements

* 引入 SQLite 本地存储和迁移机制。
* 实现 Task CRUD：创建、列表、更新状态、归档。
* 实现 Task Snapshot：task_id、repository_path、branch、prompt、summary、change_stats、created_at。
* 前端实现 Timeline 面板、当前任务状态和任务详情入口。
* 所有时间使用统一 UTC 表示。

## Acceptance Criteria

* [x] 用户可以创建 Task，并在 Timeline 中看到它。
* [x] 用户可以归档 Task，归档后状态正确。
* [x] 应用重启后 Task Timeline 数据仍存在。
* [x] 快照能保存当前仓库和变更统计的最小信息。
* [x] SQLite 初始化和重复迁移安全。

## Out of Scope

* Agent hook 自动采集。
* 高级 Task Boundary Detection。

## Verification

* [x] `cargo test --manifest-path src-tauri\Cargo.toml`
* [x] `npm run lint`
* [x] `npm run build`
* [ ] 前端手动验证空态、创建态、归档态。
