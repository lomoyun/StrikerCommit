# MVP Integration Hardening

## Goal

打通 ADW MVP 端到端流程，补齐可用性、错误态、性能基线和交付文档。

## Dependencies

* 依赖所有 MVP 功能子任务完成：
  * `06-10-mvp-project-shell`
  * `06-10-mvp-repository-diff`
  * `06-10-mvp-task-timeline`
  * `06-10-mvp-summary-panel`
  * `06-10-mvp-cleanup-panel`
  * `06-10-mvp-commit-center`

## Requirements

* 打通流程：打开仓库 -> 创建 Task -> 查看 diff -> 生成 summary -> 查看 cleanup -> 生成 commit preview。
* 补齐关键 empty/loading/error/degraded AI 状态。
* 在真实或 fixture Git 仓库上执行 smoke test。
* 记录 Git status/diff 扫描性能基线。
* 整理 README、使用说明和已知限制。
* 确认 MVP 不执行真实 commit，不自动删除 cleanup 候选文件。

## Acceptance Criteria

* [ ] 端到端流程可手动完成。
* [x] lint/typecheck/build 或项目等价验证完成并记录结果。
* [x] 关键失败场景有用户可理解提示。
* [x] README 说明 MVP 能力、限制和本地运行方式。
* [x] 性能基线记录到任务或文档。

## Out of Scope

* 新增大功能。
* 深度 Agent 集成。
* Release Timeline。

## Verification

* [x] 全量项目验证命令：`cargo test --manifest-path src-tauri\Cargo.toml`、`npm run lint`、`npm run build`
* [x] Git 扫描性能基线：`git status --porcelain=v1` 282.89 ms；`git diff --numstat` 196.29 ms
* [x] 静态预览 smoke：`npm run dev` 后 `http://127.0.0.1:1420/` 返回 HTTP 200。
* [ ] Tauri runtime 手动 smoke test。
* [x] 检查 destructive action 不会无确认执行：MVP 无真实 commit/delete 后端命令，README 已记录限制。
