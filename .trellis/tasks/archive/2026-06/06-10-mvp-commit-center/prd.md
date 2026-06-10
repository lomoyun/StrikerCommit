# MVP Commit Center

## Goal

实现 Smart Commit Center 的建议和预览能力：生成 commit type、commit message、拆分建议，并允许用户编辑预览，但不执行真实 `git commit`。

## Dependencies

* 依赖 `06-10-mvp-repository-diff` 的变更列表和 diff 统计。
* 可复用 `06-10-mvp-summary-panel` 的 AI Provider 抽象。
* 必须读取 backend quality/error、frontend component/type-safety、shared contracts spec。

## Requirements

* 实现本地规则 commit type 和 message 建议。
* 可选使用 AI 优化 commit message；AI 不可用时返回规则建议。
* 返回 `CommitSuggestion`：type、message、body、split_suggestions、confidence、warnings。
* 前端 Commit Center 展示 type、message 编辑器、拆分建议和 Commit Preview。
* MVP 不提供执行真实 commit 的按钮或后端命令。

## Acceptance Criteria

* [x] 用户可以看到 commit type 和 message 建议。
* [x] 用户可以编辑 commit message 预览。
* [x] 用户可以看到拆分建议。
* [x] AI 不可用时仍有规则建议。
* [x] UI 不会执行真实 `git commit`。

## Out of Scope

* `git add`、`git commit`、amend、push。
* Commit template system 的完整团队模板管理。

## Verification

* [x] 规则建议单元测试：`cargo test --manifest-path src-tauri\Cargo.toml`
* [x] Mock AI 成功/失败测试：`cargo test --manifest-path src-tauri\Cargo.toml`
* [x] 前端 lint：`npm run lint`
* [x] 前端构建：`npm run build`
* [ ] 前端手动验证编辑和预览。
