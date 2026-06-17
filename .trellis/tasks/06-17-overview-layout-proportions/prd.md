# Overview Layout Proportions Alignment

## Background

设计图的 Overview 是三栏驾驶舱 + 底部关系总览。当前实现虽然已有三栏，但中间 Session 区域被横向拉伸，产生大面积空白；右侧文件视图相对窄，Mini Diff 空间紧张。

## Goal

调整 Overview 主体比例，使页面在 1440、1680、1920 宽度下都更接近设计图的块状工作台，而不是拉伸的数据面板。

## Required Changes

- 将 Overview 主体约束为稳定的三栏比例：左侧 Git 概览、中间 Session/Turn、右侧文件视图。
- 减少中间区域横向空白，优先让 Session 卡片和 Turn 卡片保持可读宽度。
- 保证底部关系总览首屏稳定可见，不被主内容挤出视口。
- 各区域使用 16px 左右间距，卡片内部保持 12-16px 留白。
- 避免页面级滚动承载所有内容；主要区域内部自行滚动。

## Acceptance Criteria

- 1440x1000 下底部关系总览完整可见。
- 中间 Session 区域没有超过一个卡片高度的大面积空白。
- 右侧文件视图和 Mini Diff 至少能同时显示主要内容。
- Terminal 底栏不遮挡 Overview 主内容。

## Validation

- `npm run lint`
- `npm run build`
- Chrome headless 截图检查 1440x1000、1680x1050、1920x1080。
