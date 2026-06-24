# Fact Chain Graph v1

## Product Description

Fact Chain Graph v1 是 Overview 的核心。它用五列分层有向图展示：

```text
Git | Session | Turn | File | Commit / Proposal
```

用户进入 Overview 后，应能看到“意图如何流向代码结果”：哪个 Session 产生哪些 Turn，哪些 Turn 改了哪些文件，这些文件进入哪个 Commit Proposal 或真实 Commit。

## Current Implementation

- Overview 已有 `RelationshipOverview`。
- 当前节点可跳转，但图谱仍是静态关系卡片。
- 文件影响区域已做分组，Changes 已有 Commit Proposal Stack。

## Gap

- 已有 Phase 0 的 `buildFactChainGraph()` 基础模型，但尚未接入 Overview UI。
- 没有 DAG / Sankey 风格五列布局。
- 没有边权重、链路高亮、evidence edge style。
- 没有 FILE lane 折叠展开。
- Commit 列没有统一区分 Known / Inferred / Proposal。

## Scope

- 第一版只做 Review 模式。
- 不做力导向图。
- 不做复杂动画。
- 不直接执行任何 Git 操作。
- Reuse 模式等 Context Pack 先落地后再接入。

## Child Tasks

1. `06-23-fact-graph-data-adapter`
2. `06-23-fact-graph-layout-renderer`
3. `06-23-fact-graph-evidence-visuals`
4. `06-23-fact-graph-node-navigation`
5. `06-23-fact-graph-file-lanes`
6. `06-23-fact-graph-review-mode`

## Acceptance Criteria

- Overview 能展示基于 `factChainModel.ts` 的五列事实链图谱。
- 点击节点能高亮上下游链路。
- 证据等级能通过边样式和 legend 解释。
- 文件多时默认显示 lane，按需展开。
- 节点跳转保留当前 ReviewContext。

## References

- Parent roadmap: `../06-23-fact-chain-workbench-extensions/phase-roadmap.md`
