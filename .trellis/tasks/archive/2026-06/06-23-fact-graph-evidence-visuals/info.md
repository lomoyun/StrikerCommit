# Graph Evidence Visual Encoding

## 执行前校验

产品实现目标：让图谱边在视觉上诚实表达 Captured / Scanned / Assigned / Inferred / Known。

当前代码和功能是否实现：未实现。Evidence badge 存在，但图谱没有 edge encoding。

差多少：缺少边样式、legend、hover tooltip、色彩 token。

任务评估：低风险，但 UX 风险是把不确定边画得太像事实。

执行边界：不使用大面积彩色背景；Assigned 不用绿色；颜色不能是唯一信息。

验收证据：每种 evidence edge 都有线型、标签和 tooltip 解释。

