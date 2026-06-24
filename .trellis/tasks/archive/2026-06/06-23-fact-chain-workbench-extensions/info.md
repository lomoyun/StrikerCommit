# Fact Chain Workbench Extensions

## 执行前校验

产品实现目标：把不可变事实链作为全局底座，落地关系图谱、Context Pack、Curated View、Latest Turn Undo Plan 四组能力的任务体系。

当前代码和功能是否实现：部分实现。已有 ReviewContext、EvidenceLevel、Commit Proposal、RelationshipOverview，但没有统一 Fact Chain 和三类派生产物。

差多少：缺少统一事实层模型、五列图谱、Context Pack、Curated View、Undo Plan。

任务评估：复杂产品规划任务，当前阶段只落地设计和 Trellis task，不改业务代码。

执行边界：不修改后端业务，不执行 Git 操作，不把派生对象当事实。

验收证据：`phase-roadmap.md`、5 个阶段 PRD、30 个子任务 info 文件和 Trellis parent-child 结构存在。

