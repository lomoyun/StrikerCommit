# Overview Relationship Overview Alignment

## Background

设计图底部关系总览用四张大卡片明确表达 `Git 仓库 -> Session -> Turn -> File 影响`。当前实现已有四节点，但图标、色彩、箭头和统计层级较弱。

## Goal

强化底部关系链，让用户不用进入详情页也能理解 Git、Session、Turn、File 的层级关系和整体状态。

## Required Changes

- 标题使用 `关系总览：Git 仓库 -> Session -> Turn -> File 影响`。
- 四张关系卡增加大图标和语义色边框：Git、Session、Turn、File。
- 每张卡展示主统计和 2-3 个子统计。
- 箭头连接更明显，保持简洁，不做复杂节点网络图。
- 点击 Git / Session / Turn / File 卡片仍可定位或切换到对应内容。

## Acceptance Criteria

- 关系总览在 1440px 宽度下完整可见。
- Git -> Session -> Turn -> File 的方向关系一眼可见。
- 卡片颜色克制，不出现大面积渐变或强阴影。
- 点击交互保留，不产生不可用占位按钮。

## Validation

- `npm run lint`
- `npm run build`
- 截图检查 Overview 首屏。
