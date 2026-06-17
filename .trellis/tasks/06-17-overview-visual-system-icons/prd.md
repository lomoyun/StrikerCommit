# Overview Visual System Icons Alignment

## Background

设计图大量依赖图标和语义色建立信息层级：代码、分支、commit、用户组、文件、机器人、过滤、排序、文件夹等。当前 Overview 已有 token，但图标覆盖和视觉层级仍不统一。

## Goal

统一 Overview 的图标、状态、字号、边框、阴影和中英文文案，使实际页面接近设计图的专业工作台质感。

## Required Changes

- 为 Overview 关键行为和状态补齐 lucide 图标。
- 统一状态色：进行中蓝色、成功绿色、等待/暂停橙色、失败红色、中断中性灰/橙色。
- 所有状态使用共享 `StatusBadge`，不在模块内重复设计状态样式。
- 统一圆角、边框、阴影和字体层级，避免页面大面积空白或一色化。
- Overview 文案优先简体中文，保留技术标识符英文。
- 图标按钮提供 `title` 或可访问标签。

## Acceptance Criteria

- Overview 中 Git、Session、Turn、File 四类对象都有一致图标语言。
- 选中状态不使用绿色；绿色只表达成功。
- Light/Dark 下 token 映射完整，状态和 diff 颜色可读。
- 页面不出现过度渐变、玻璃拟态、强发光或重阴影。

## Validation

- `npm run lint`
- `npm run build`
- Light/Dark 各截一张 Overview 图检查视觉一致性。
