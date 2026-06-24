# Latest Turn Undo Plan v1

## Product Description

Latest Turn Undo Plan 是唯一接近真实工作区变更的能力，但第一版仍坚持产品边界：StrikerCommit 只做归因、校验和命令建议，Git 执行真实状态变更。

只允许撤回 timeline 栈顶 Turn。这个约束把问题从 rebase 级复杂度降到安全的栈顶 undo。

## Current Implementation

- Session 能展示 Turn 文件影响。
- Changes 能展示 Git 文件状态。
- Commit Proposal 能生成可复制 Git 命令。
- 没有 Undo Plan。

## Gap

- 无法判断某 Turn 是否最新。
- 无法审计该 Turn 的文件是否被后续修改。
- 无法生成 stash/restore/clean/revert 命令。
- 没有确认 UI 和恢复说明。

## Scope

- 不自动执行 Git 命令。
- 不支持任意中间 Turn 回退。
- 无法确认安全时阻断危险命令，只给 Hide/Exclude 软操作。
- 已提交到 HEAD 的场景默认推荐 `git revert HEAD`，不默认 reset。

## Child Tasks

1. `06-23-latest-turn-eligibility-gate`
2. `06-23-undo-impact-audit`
3. `06-23-undo-git-command-generator`
4. `06-23-undo-confirmation-ui`
5. `06-23-undo-soft-state-restore`
6. `06-23-undo-safety-tests`

## Acceptance Criteria

- 非最新 Turn 不显示危险撤回入口。
- 最新 Turn 撤回前显示影响文件和风险。
- 命令序列包含 stash 兜底和 restore/clean/revert 建议。
- UI 明确说明命令不会自动执行。
- Turn soft marker 不删除事实。

## References

- Parent roadmap: `../06-23-fact-chain-workbench-extensions/phase-roadmap.md`

