# Fact Chain Foundation

## Product Description

Fact Chain Foundation 是后续四个功能共享的底座。它定义什么是不可变事实、什么是派生视图、什么是用户引用、什么只是命令建议。

核心原则：

```text
Git -> Session -> Turn -> File -> Diff -> Commit / Proposal
```

事实层只能来自 Git、Session snapshot、Turn event、File diff、真实 commit 记录。用户不能改事实，只能创建事实之上的 view/reference/annotation/proposal/command plan。

## Current Implementation

- 已有 `ReviewContext` 作为跨视图坐标。
- 已有 `EvidenceLevel` copy。
- 已有 `CommitProposal`，但它仍是局部模型。
- 已有 `GitBindingPanel`，能表达 branch relation 的证据等级。

## Gap

- 没有统一 Fact Chain taxonomy。
- 没有统一 graph node / edge view model。
- 没有 edge-level evidence semantics。
- Context Pack、Curated View、Undo Plan 的持久化边界未定义。

## Scope

- 只定义基础模型、selectors、文档和测试。
- 不改后端 schema。
- 不改变现有 Git 操作逻辑。
- 不把 Proposal 渲染为真实 commit。

## Child Tasks

1. `06-23-fact-chain-taxonomy`
2. `06-23-fact-chain-view-model`
3. `06-23-fact-chain-evidence-edges`
4. `06-23-fact-chain-navigation-contract`
5. `06-23-fact-chain-persistence-boundary`

## Acceptance Criteria

- 每个对象能判断属于 Fact / Derived View / Reference / Annotation / Proposal / Command Plan。
- Fact Chain graph 数据可以从当前 review session 派生。
- 每条边都有 evidence level 和用户文案。
- 任意节点能映射到 ReviewContext 或明确不可导航原因。
- 持久化边界不把 UI draft 当事实层 source of truth。

## References

- Parent roadmap: `../06-23-fact-chain-workbench-extensions/phase-roadmap.md`

