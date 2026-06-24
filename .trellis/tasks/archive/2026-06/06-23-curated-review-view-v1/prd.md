# Curated Review View v1

## Product Description

Curated Review View 是审查叙事层。它允许用户在不改动原始 Session 的情况下，把一个或多个 Session 的 Turn 组织成一条“给人看懂”的审查线。

它的本质是 ordered references，不是复制内容。

## Current Implementation

- 当前 Session 页面展示 raw Session timeline。
- Turn timeline 已是倒序/垂直工作流。
- ReviewContext 能定位 Session/Turn/File。

## Gap

- 没有 curated view 数据模型。
- 不能隐藏、重排、跨 Session 引用 Turn。
- 没有 `Curated view · 7 of 11 turns · 2 sessions` 诚实标识。
- Commit Proposal / Export 不知道当前是否基于 curated scope。

## Scope

- Curated View 是高级派生模式，不替代默认 raw Session。
- 隐藏 Turn 不是删除。
- 跨 Session 拼接必须显示来源 badge。
- 第一版可以先做 draft persistence，后端持久化另行设计。

## Child Tasks

1. `06-23-curated-view-data-model`
2. `06-23-curated-turn-inclusion-editor`
3. `06-23-curated-source-badges`
4. `06-23-curated-raw-session-toggle`
5. `06-23-curated-downstream-disclosure`
6. `06-23-curated-view-persistence-draft`

## Acceptance Criteria

- Curated View 永远自报自己是 curated。
- 被隐藏 Turn 可恢复，原事实不变。
- 外来 Turn 显示来源 Session。
- 可一键回 raw Session。
- 下游导出/提交建议带 curated disclosure。

## References

- Parent roadmap: `../06-23-fact-chain-workbench-extensions/phase-roadmap.md`

