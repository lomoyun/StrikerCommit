# Graph File Lane Grouping

## 执行前校验

产品实现目标：FILE 列默认按 Core / Tests / Config / Docs / Debug / Other 折叠成泳道。

当前代码和功能是否实现：部分实现。已有 `turnFileGroupingModel` 和 Overview 文件影响分组。

差多少：图谱 FILE 列没有 lane 聚合和按 Turn 展开文件束。

任务评估：低到中风险。优先复用现有分组，不另造分类规则。

执行边界：不隐藏风险文件；折叠 lane 必须显示数量、增删、风险摘要。

验收证据：文件多时图谱默认可读；点击 Turn 或 lane 展开对应文件。

