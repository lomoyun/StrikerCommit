# Context Pack Dock v1

## Phase 2 completion record

Implemented the Context Pack derived layer without mutating fact-chain data.

- Added `src/features/workspace/contextPackModel.ts` for pack drafts, provenance, quality, staleness, export, seed prompts, and feedback.
- Added `src/features/workspace/ContextPackDock.tsx` with save review, reorder, remove, feedback, human note, copy context, AGENTS snippet, and seed actions.
- Connected save entry points for Turn summaries, files, and Prompt Trace events.
- Persisted the current Context Pack in frontend localStorage.
- Validation passed: `npm run test:review-session`, `npm run build`, `npm run lint`.

## 执行前校验

产品实现目标：把历史 Agent 执行沉淀成可复用 Context Pack，服务下一次 Session。

当前代码和功能是否实现：未实现。没有 Context Pack 模型、dock 或保存入口。

差多少：缺少数据模型、保存入口、dock UI、出处/成色/时效、导出和 seed。

任务评估：Phase 2，是产品长期壁垒；依赖事实链和图谱导航。

执行边界：只编辑引用，不复制或改写事实；Seed 第一版只生成草案。

验收证据：7 个 Context Pack 子任务完成，用户可保存、整理、导出上下文。
