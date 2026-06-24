# Curated Review View v1

## Phase 3 completion record

Implemented Curated Review View as a derived review narrative layer over raw Session facts.

- Added `src/features/workspace/curatedReviewModel.ts` for Turn references, hiding, ordering, source metadata, raw visibility, and disclosure text.
- Connected Session UI banner with `Curated view · x of y turns · n sessions`, raw-session toggle, and exit action.
- Added Turn timeline controls for hide, restore, move up, and move down in curated mode.
- Scoped files/Diff to included curated Turns while raw mode still shows the complete Session.
- Persisted curated draft state in frontend localStorage.
- Validation passed: `npm run test:review-session`, `npm run build`, `npm run lint`.

## 执行前校验

产品实现目标：让用户用 Turn 引用组织审查叙事，而不修改原始 Session。

当前代码和功能是否实现：未实现。当前只有 raw Session timeline。

差多少：缺少 curated view model、隐藏/重排/跨 Session 引用、raw toggle、下游 disclosure。

任务评估：Phase 3，高价值但非默认路径；应在事实链和 Context Pack 基础稳定后做。

执行边界：Curated View 只保存引用；隐藏不是删除；跨 Session 必须显示来源。

验收证据：6 个 Curated View 子任务完成，视图自报范围并可回 raw Session。
