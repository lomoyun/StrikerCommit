# MVP Summary Panel

## Goal

实现当前任务或工作区变更摘要，AI 可用时使用 Provider，不可用时使用本地规则 fallback。

## Dependencies

* 依赖 `06-10-mvp-repository-diff` 的变更和 diff 数据。
* 可与 `06-10-mvp-task-timeline` 集成保存摘要快照。
* 必须读取 backend error/logging/quality、frontend hooks/components、shared contracts spec。

## Requirements

* 定义 AI Provider 抽象和配置入口。
* 实现规则摘要 fallback，基于文件状态、diff 统计和变更类型生成摘要。
* 返回 `SummaryResult`：mode、main_changes、possible_impact、suggested_verification、warnings。
* Provider 缺失、失败或超时时不阻塞本地摘要。
* 前端 Summary 面板展示 loading、AI 成功、规则降级、错误状态。

## Acceptance Criteria

* [x] 用户可以对当前变更生成摘要。
* [x] 无 AI key 或 Provider 失败时仍能得到规则摘要。
* [x] 摘要包含主要改动、可能影响、建议验证点。
* [x] Provider 错误不会破坏仓库状态和 diff UI。

## Out of Scope

* 多 Provider 完整管理 UI。
* 云同步或团队共享摘要。

## Verification

* [x] Mock Provider 成功、失败、超时：`cargo test --manifest-path src-tauri\Cargo.toml`
* [x] 规则 fallback 单元测试：`cargo test --manifest-path src-tauri\Cargo.toml`
* [x] 前端 lint：`npm run lint`
* [x] 前端构建：`npm run build`
* [ ] 前端手动验证 Summary 面板状态。
