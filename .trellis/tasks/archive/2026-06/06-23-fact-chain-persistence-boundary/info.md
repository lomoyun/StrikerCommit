# Fact Chain Persistence Boundary

## 执行前校验

产品实现目标：定义事实链扩展的数据持久化边界，避免前端 draft 成为事实 source of truth。

当前代码和功能是否实现：部分实现。已有 ReviewContext local persistence；没有 Context Pack、Curated View、Undo marker 策略。

差多少：缺少每类数据 owner、存储位置、恢复策略、删除策略和同步策略。

任务评估：设计任务，风险在于边界不清会污染后续实现。

执行边界：本任务不做 DB migration，不新增 Tauri command，只写设计和可能的接口草案。

验收证据：设计文档覆盖 UI preference、workspace relation、historical evidence、derived draft 四类数据。

