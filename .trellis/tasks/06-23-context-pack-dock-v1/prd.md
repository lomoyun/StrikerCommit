# Context Pack Dock v1

## Product Description

Context Pack Dock 是复用层。它让用户从历史 Session 中摘取经过现实检验的上下文片段，组装成给下一个 Agent 使用的 Context Pack。

Context Pack 不是给人复盘的叙事，而是给 Agent 的输入资产。

每条 item 必须显示：

- 出处：Session / Turn / File / Prompt trace。
- 成色：verified / unverified / from reverted。
- 时效：fresh / stale / unknown。

## Current Implementation

- Session 已能展示 Turn、Prompt trace、文件和 diff。
- EvidenceLevel 和 Commit Proposal 已有基础。
- 没有保存上下文资产的模型或 UI。

## Gap

- 没有 ContextPack / ContextPackItem 模型。
- 没有 Save to context 入口。
- 没有 dock、重排、移除、human note。
- 没有 staleness 和 quality 计算。
- 没有 Copy as context / Export AGENTS.md snippet。

## Scope

- 第一版可以前端 draft 为主，但必须明确不是事实层。
- Seed new session 只生成 seed 草案，不启动 Agent。
- 不用 LLM 自动判定质量为最终事实。

## Child Tasks

1. `06-23-context-pack-data-model`
2. `06-23-context-save-entry-points`
3. `06-23-context-pack-dock-ui`
4. `06-23-context-item-provenance-quality`
5. `06-23-context-staleness-detection`
6. `06-23-context-pack-export-seed`
7. `06-23-context-pack-feedback-loop`

## Acceptance Criteria

- 用户能从 Turn / prompt trace / file diff 保存 item。
- Dock 显示 item 数、session 数、reverted 数。
- item 可追溯回源 Turn。
- 导出内容包含来源、成色和时效。
- Pack 编辑只改引用，不改事实。

## References

- Parent roadmap: `../06-23-fact-chain-workbench-extensions/phase-roadmap.md`

