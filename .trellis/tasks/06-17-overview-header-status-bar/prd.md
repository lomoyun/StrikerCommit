# Overview Header Status Bar Alignment

## Background

设计基准：`docs/overview.png`。当前效果基准：`docs/now_overview1.png`。

当前 Overview 顶部把品牌、视图切换、状态卡片、搜索、完整路径和操作按钮挤在同一行。设计图里顶部更像一个 B 端工作台全局状态栏：左侧是强品牌入口，右侧是少量关键状态卡片和低频操作。

## Goal

让顶部状态栏接近设计图：用户进入 Overview 时先看到产品身份和 4 个核心项目状态，而不是被路径输入和低频按钮打断。

## Required Changes

- 左侧品牌从 `ADW / AI Development Workspace` 调整为更强的 `Vibe Coding 工作台` 形式，保留项目名作为次级信息。
- 顶部核心状态卡片收敛为 4 个：分支、最新提交、活跃 Session、变更文件。
- 状态卡片使用图标 + 标签 + 核心值，带浅色语义背景和细边框。
- 完整项目路径移动到更多菜单，不在 Overview 顶栏长期占据宽度。
- 搜索、打开项目、刷新、主题、设置、更多保留，但视觉权重低于核心状态。

## Acceptance Criteria

- 1440px 宽度下顶部不发生拥挤、截断或按钮互相覆盖。
- 分支、最新提交、活跃 Session、变更文件 4 个状态卡片一眼可扫。
- 完整路径仍可查看和编辑，但默认不抢占主视觉。
- Light/Dark 下图标、边框、文字和状态色均可读。

## Validation

- `npm run lint`
- `npm run build`
- 截图检查 `http://127.0.0.1:1420/?view=overview`
