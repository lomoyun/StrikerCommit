# Overview Session Turn Flow Alignment

## Background

设计图中间是 Overview 核心：Session 编号时间线 + 当前 Session 展开 + Turn 卡片列表。当前实现已有纵向 Session，但展开态太平，Turn 缺少机器人图标、连接点和设计图中的结构。

## Goal

让中间区域清楚表达 `Session -> Turn` 的执行流程，当前 Session 展开态接近设计图，折叠 Session 保持高可扫读性。

## Required Changes

- Session 左侧增加编号圆点和贯穿时间线。
- 当前 Session 展开时使用品牌色描边和连接点。
- 展开 Session 左侧显示标题、状态、开始时间、持续时间。
- 展开 Session 右侧显示 Turn 卡片：机器人图标、Turn 编号、摘要、状态、文件数、增删统计、时间。
- 折叠 Session 显示 Turn 数、文件数、成功率和右侧进入箭头。
- 顶部增加 `全部展开` 和筛选/排序图标按钮。

## Acceptance Criteria

- 当前 Session 和当前 Turn 的选中状态清晰可见。
- Turn 不再表现为单行弱列表，而是独立卡片。
- Session 状态、Turn 状态统一使用 `StatusBadge`。
- 点击 Session / Turn 仍能联动右侧文件视图和 Mini Diff。

## Validation

- `npm run lint`
- `npm run build`
- `npm run test:review-session`
- 手动检查 Session 点击、Turn 点击、文件范围联动。
