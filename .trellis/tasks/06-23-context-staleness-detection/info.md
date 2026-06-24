# Context Staleness Detection

## 执行前校验

产品实现目标：判断 Context item 引用的文件从历史 capture 到当前 head 是否可能过期。

当前代码和功能是否实现：未实现。没有 staleness 计算。

差多少：缺少 file path -> current git state / snapshot comparison 的模型。

任务评估：中到高风险。后端证据不足时必须显示 unknown，不可假装 stale/fresh。

执行边界：第一版可保守使用文件路径和当前变更状态；不做昂贵全量历史扫描。

验收证据：item 能显示 fresh / stale / unknown，stale copy 包含 changed since 提示。

