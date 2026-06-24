# Fact Chain Evidence and Edge Semantics

## 执行前校验

产品实现目标：将 Evidence Level 映射为图谱边样式和 legend 文案。

当前代码和功能是否实现：部分实现。`evidenceModel.ts` 有用户文案，但没有边级视觉语义。

差多少：缺少 Captured 实线、Scanned 细线、Assigned amber 虚线、Inferred 点线、Known 强事实边的规范。

任务评估：低风险。主要是样式 token、copy 和 helper。

执行边界：不改变 evidence 枚举含义；不通过颜色单独表达信息。

验收证据：edge style helper 和 legend 文案能解释每类边证明了什么、没有证明什么。

