# MVP Project Shell

## Goal

初始化 ADW 的 Tauri + React + TypeScript 应用骨架，建立可运行的桌面工作台第一屏，为后续 Git、Task、Summary、Cleanup、Commit Center 功能提供稳定扩展点。

## Dependencies

* 父任务：`.trellis/tasks/06-10-docs-requirements-dev-tasks`
* 必须先读取：
  * `.trellis/spec/backend/index.md`
  * `.trellis/spec/frontend/index.md`
  * `.trellis/spec/shared/index.md`

## Requirements

* 初始化 Tauri、React、TypeScript、Tailwind、shadcn/ui 基础工程。
* 建立应用脚本：dev、build、typecheck、lint 或项目等价命令。
* 建立 ADW 工作台布局：顶部状态栏、左侧 Timeline 区、中间 Changes/Diff 区、右侧 Project Map/AI Insight、底部多标签面板。
* 建立前后端 IPC 类型边界和 typed invoke 包装位置。
* 页面第一屏直接进入工作台，不做营销 landing page。

## Acceptance Criteria

* [x] 应用可本地启动并展示 ADW 工作台骨架。
* [x] TypeScript、Tailwind、基础组件体系可用。
* [x] Rust/Tauri 入口存在，并有至少一个健康检查或版本信息 IPC 示例。
* [x] 共享类型位置已建立，后续子任务可扩展核心模型。
* [x] 布局在桌面窗口下不重叠、不溢出核心导航。

## Out of Scope

* 真实 Git 扫描。
* SQLite 持久化。
* AI Provider 调用。
* Cleanup 和 Commit Suggestion 真实逻辑。

## Verification

* `npm run typecheck` 通过。
* `npm run lint` 通过。
* `npm run build` 通过。
* `cargo check --manifest-path src-tauri\Cargo.toml` 通过。
* `npm run dev` 已改为静态预览服务，`http://127.0.0.1:1420` 返回 HTTP 200，页面 title 为 `ADW`。
* Windows 当前环境下 `vite:dev` 可能因 Vite/esbuild 子进程或 realpath 优化触发 `spawn EPERM`；MVP shell 采用 `npm run build` + 静态预览规避该环境问题。
