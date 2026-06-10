# MVP Cleanup Panel

## Goal

实现工作区清理建议，识别 debug/temp/cache/log/build artifact/untracked 候选项，并以安全的 UI 展示建议动作。

## Dependencies

* 依赖 `06-10-mvp-repository-diff` 的仓库路径和变更列表。
* 必须读取 backend cleanup safety、frontend component quality、shared contracts spec。

## Requirements

* Rust Core 实现 Cleanup Analysis API。
* 返回 `CleanupSuggestion`：path、category、action、reason、requires_confirmation。
* 支持建议动作：Commit / Review / Delete / Ignore。
* Delete 动作必须显示二次确认；MVP 默认不自动删除文件。
* 后端必须校验候选路径在当前仓库边界内。
* 前端 Cleanup Panel 按类别和建议动作展示候选项。

## Acceptance Criteria

* [x] 用户可以看到 Cleanup 候选项。
* [x] 每个候选项有类别、建议动作和原因。
* [x] Delete 候选项不会单击即删除。
* [x] 仓库边界外路径被后端拒绝。
* [x] 空候选项有清晰空态。

## Out of Scope

* 自动删除。
* 复杂 ignore 文件编辑策略。

## Verification

* [x] Cleanup 规则单元测试：`cargo test --manifest-path src-tauri\Cargo.toml`
* [x] 路径边界安全测试：`cargo test --manifest-path src-tauri\Cargo.toml`
* [x] 前端 lint：`npm run lint`
* [x] 前端构建：`npm run build`
* [ ] 前端确认流手动验证。
