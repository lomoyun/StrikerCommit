# Curated View Persistence Draft

## 执行前校验

产品实现目标：定义 Curated View 草稿如何保存、恢复、删除。

当前代码和功能是否实现：未实现。

差多少：没有 persistence owner、draft key、后端持久化草案。

任务评估：设计优先。第一版可 local draft，长期应后端持久化。

执行边界：保存引用，不保存 Turn 内容副本；删除 view 不删除事实。

验收证据：设计文档列出 local draft 与 backend persistence 的迁移路径。

