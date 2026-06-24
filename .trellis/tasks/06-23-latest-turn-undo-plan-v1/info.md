# Latest Turn Undo Plan v1

## Phase 4 completion record

Implemented latest-Turn undo as a command-plan layer. The UI does not execute Git commands.

- Added `src/features/workspace/latestTurnUndoModel.ts` with latest-turn eligibility, impact files, command generation, and recovery guidance.
- Added Session toolbar gating: latest Turn can open `Undo latest turn...`; older Turns show `not latest turn`.
- Added Undo command panel with stash, restore, clean, recovery command, warnings, and copy action.
- Added soft `Undo planned` state in the Turn timeline via frontend localStorage.
- Validation passed: `npm run test:review-session`, `npm run build`, `npm run lint`.

## 执行前校验

产品实现目标：为最新 Turn 提供安全的撤回命令建议。

当前代码和功能是否实现：未实现。没有 latest turn undo 模型、审计或命令生成器。

差多少：缺少资格校验、影响审计、Git 命令生成、确认 UI、软标记和测试。

任务评估：Phase 4，是唯一接近真实工作区变更的能力，必须最后做且保守。

执行边界：只允许最新 Turn；只生成命令不执行；无法确认安全时阻断危险命令。

验收证据：6 个 Undo 子任务完成，非最新 Turn 不可撤回，最新 Turn 命令可复制且可恢复。
