# P0 设计

## State Contract

用判别联合表达工作台入口状态，避免用 `liveData ? live : demo` 隐式决定产品模式。建议语义为 `unselected | loading | error | empty | live | demo`，其中每个状态都携带自身最小数据；只有 `live`/`demo` 可以进入完整 V2Data 渲染。

`useRepositoryWorkspace` 拥有 repository 请求状态，`App` 负责组合顶层状态，Workbench Shell 负责展示恢复动作。Rust 继续返回结构化 `AppError`，React 不推断 Git 错误原因。

## Terminology Contract

- 用户导航：概览、审查、提交准备、智能体。
- 保留专业对象：Session、Turn、Diff、Fact Chain、Context Pack。
- Task：可选工作目标分组；Session：一次可审查 Agent 活动。
- Commit Plan：整份提交准备草稿；Commit Proposal：其中一条候选提交；AI Enhancement：可选 inferred 建议。

## Legacy Boundary

生成明确清单记录不可达的旧组件、仍复用的 hook/service/model 和禁止的新依赖。通过文档、注释或 lint/测试约束隔离；本任务不删除文件。

## Compatibility

内部 `overview/session/changes/agent`、ReviewContext query 和 localStorage 选择坐标保持兼容。词典 zh/en 同步修改。
