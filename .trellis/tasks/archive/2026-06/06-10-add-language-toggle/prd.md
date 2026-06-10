# Add Language Toggle

## Goal

在当前 ADW 页面增加中文 / English 切换开关，让主要界面文案可以在两种语言之间切换。

## Requirements

* 在页面顶部加入语言切换控件。
* 支持 `en` 和 `zh` 两种语言。
* 覆盖当前主要前端静态 UI 文案：状态栏、Timeline、Summary、Cleanup、Commit、占位状态和按钮文案。
* 语言状态仅保存在前端本地状态中，本任务不引入持久化配置。
* 不修改 Rust 后端 IPC 字段，不翻译后端返回的动态错误内容。

## Acceptance Criteria

* [x] 用户可以在当前页面切换中文 / English。
* [x] 切换后主要按钮、标题、空态和说明文案立即更新。
* [x] 不影响已有 Tauri IPC、仓库扫描、任务、摘要、清理和提交预览流程。
* [x] `npm run lint` 和 `npm run build` 通过。

## Verification

* [x] `npm run lint`
* [x] `npm run build`
* [x] 静态预览 HTTP 200：`http://127.0.0.1:1420/`

## Out of Scope

* 完整 i18n 框架。
* 持久化语言偏好。
* 后端错误和 Git 输出翻译。
* 多语言资源文件拆包。

## Technical Approach

* 在前端新增轻量 `Language` 类型和 `copy` 字典。
* 在 `App` 中维护语言状态，并传给主要组件。
* 组件使用传入的文案对象渲染静态 UI。

## Technical Notes

* 影响范围预计集中在 `src/app/App.tsx` 和当前主要 React 组件。
* 采用最小实现，避免引入新依赖。
