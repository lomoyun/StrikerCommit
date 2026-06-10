# MVP Repository Diff

## Goal

实现打开本地 Git 仓库、读取当前分支和工作区变更，并在前端展示变更列表与文本 diff。

## Dependencies

* 依赖 `06-10-mvp-project-shell` 的 Tauri/React 骨架和 IPC 类型边界。
* 必须读取 backend、frontend、shared spec。

## Requirements

* Rust Core 支持选择或传入本地 Git 仓库路径。
* 返回 `RepositoryStatus`：仓库路径、当前分支、dirty 状态、扫描耗时、变更列表、warnings。
* 返回 `FileChange`：路径、状态、是否二进制、增删行统计。
* 支持 Modified / Added / Deleted / Untracked 分类。
* 支持文本文件 diff；二进制、过大或不可用 diff 返回明确状态和 warning。
* 前端实现 Change Explorer 和 Diff Viewer。

## Acceptance Criteria

* [x] 用户可以打开一个 Git 仓库并看到分支和变更列表。
* [x] 变更按 Modified / Added / Deleted / Untracked 分组展示。
* [x] 点击文本变更文件可查看 diff。
* [x] 二进制、过大或不可用 diff 有清晰空态。
* [x] 非 Git 目录或权限错误返回可理解错误。
* [x] 记录基础扫描耗时，为 10000+ 文件目标留出性能基线。

## Out of Scope

* Task 关联。
* AI Summary。
* Commit 执行。

## Verification

* `npm run typecheck` 通过。
* `npm run lint` 通过。
* `npm run build` 通过。
* `cargo test --manifest-path src-tauri\Cargo.toml` 通过，包含 status 解析单元测试。
* Rust Core 使用 `git` CLI 读取仓库状态、numstat 和文本 diff；前端通过 typed Tauri wrapper 调用。
