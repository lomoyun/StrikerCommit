# Overview Git Panel Alignment

## Background

设计图左栏标题为 `Git 概览`，包含当前分支、最近提交、状态概览三块。当前实现标题偏向 `当前分支`，信息存在但层级和图标表达弱。

## Goal

把左侧重构为设计图式 Git 概览，让用户快速回答：当前分支是什么、基于哪个分支、最近提交是什么、工作区是否同步。

## Required Changes

- 外层标题使用 `Git 概览`，内部拆为：当前分支、最新提交、状态概览。
- 当前分支卡片突出分支名，显示 base、ahead/behind、同步状态 badge。
- 最近提交使用纵向时间线，显示 short hash、message、时间、作者。
- 状态概览使用 2x2 小卡片，包含已提交、未提交、冲突、同步状态。
- 4 个状态卡片补充图标，并使用成功/警告/危险/信息语义色。

## Acceptance Criteria

- 左栏不再只是分支信息，而是完整 Git 概览。
- 最近提交时间线的圆点、竖线、当前提交高亮清晰。
- 状态概览卡片含图标和数值，颜色只用于表达状态。
- 没有硬编码业务假数据；优先使用现有 `GitVisualization` / `RepositoryStatus` 派生。

## Validation

- `npm run lint`
- `npm run build`
- 清洁仓库和 dirty 仓库状态下截图检查。
