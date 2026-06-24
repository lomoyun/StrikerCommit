# Fact Chain Taxonomy and Truth Boundaries

## 执行前校验

产品实现目标：定义事实层与派生层术语，确保 Git / Session / Turn / File / Diff / Commit / Proposal 不被混淆。

当前代码和功能是否实现：部分实现。已有 `ReviewContext`、`EvidenceLevel`、`CommitProposal`，但没有统一 taxonomy。

差多少：缺少 Fact / Derived View / Reference / Annotation / Proposal / Command Plan 的边界定义。

任务评估：低风险、基础设计任务。应先落文档和类型草案，再进入 UI。

执行边界：不改后端 schema，不改变现有数据字段，不把 Proposal 升级成事实。

验收证据：新增 taxonomy 文档或类型注释；能判断任意新对象属于事实层还是派生层。

