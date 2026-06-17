# Overview File Tree Mini Diff Alignment

## Background

设计图右侧是文件树 + Mini Diff。当前实现是扁平文件列表，目录层级、文件图标、筛选/排序按钮和选中文件高亮都弱于设计图。

## Goal

把 Overview 右栏升级为清晰的文件影响视图：目录树展示文件影响范围，Mini Diff 展示当前选中文件的关键片段。

## Required Changes

- 文件列表从扁平列表改为按路径聚合的目录树。
- 目录支持展开/折叠，显示 folder/file 图标和缩进层级。
- 文件行显示文件名、状态 badge、Git 状态码、增删统计。
- 顶部保留搜索，并增加筛选、排序/视图切换图标按钮。
- 当前文件使用浅蓝高亮，不使用绿色表达选中。
- Mini Diff 顶部显示当前文件路径、状态、增删统计和打开完整 Diff 入口。

## Acceptance Criteria

- `src/`、`docs/`、`tests/` 等目录能按层级展示。
- 点击文件后加载真实 diff，并更新 Mini Diff。
- Mini Diff 不承载完整代码审查，只展示关键片段。
- 空状态、无 diff、二进制/不可用 diff 状态都有清晰提示。

## Validation

- `npm run lint`
- `npm run build`
- 手动检查 modified / added / deleted / untracked 文件显示。
