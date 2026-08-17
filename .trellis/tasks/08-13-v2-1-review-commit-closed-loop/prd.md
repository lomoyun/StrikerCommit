# V2.1 P1 旗舰审查与提交闭环

## Goal

让用户从导入最新 Codex Session 开始，连续完成 Turn/File/Diff 追溯、证据与风险判断、确定性 Commit Plan 调整和命令复制，不丢失当前审查上下文。

## Requirements

- 从项目空态或审查列表两步内导入最新 Codex Session，并进入审查视图。
- ReviewContext 在概览、审查、提交准备之间保留 Session、Turn、File、Proposal 坐标并校验失效值。
- 文件可追溯来源 Turn，Turn/File 可进入相关 Commit Proposal，Proposal 可返回证据对象。
- Prompt Trace、Tool Event 和高级证据默认按需加载/展开，不阻塞 Session shell。
- Rust 确定性服务生成 Commit Plan 基础计划；无 AI 时功能完整。
- AI 只返回可选 inferred 增强，不覆盖用户决定或确定性基础计划。
- 用户可查看 Proposal 来源、理由、置信度、证据、文件、排除项并复制安全命令。

## Acceptance Criteria

- [x] 最新 Codex Session 可在两步内导入并进入 Session/Turn 审查。
- [x] File → Turn、Turn/File → Proposal、Proposal → Turn/File 的导航均可用并有目标高亮。
- [x] 刷新页面或切换视图后，有效 ReviewContext 被恢复；无效坐标安全降级。
- [x] Session shell 首屏不自动加载全部深层 Turn/Diff/Prompt 数据。
- [x] 相同输入生成相同 Commit Plan；无 API Key 时仍可完成整个流程。
- [x] AI 增强明确标记为 Inferred，不能静默改变文件分组。
- [x] Proposal 调整与复制命令具有模型测试和路径转义测试。
- [x] 前端门禁、Rust 定向测试和旗舰流程 Smoke 通过。

## Verification Evidence

- `npm run build`：TypeScript 与 Vite production build 通过。
- `npm run lint`、`npm run test:review-session`、`npm run test:session-perf`、`npm run check:legacy-ui`：全部通过。
- `cargo test`：107 项 Rust 测试通过；新增 6 项 Commit Plan 合同、确定性、风险、特殊路径和校验测试。
- `cargo fmt --check`、`git diff --check`：通过。
- `npm run smoke:session`：覆盖 Review 快速切换与 Commit Prep Proposal Stack；截图位于 `research/p0-commit-plan-ui-smoke.png`。

## Dependencies

- 依赖 `08-13-v2-1-trust-concept-foundation` 完成状态与术语合同。

## Out of Scope

- 持久化 Commit Plan 人工调整；由 P2 完成。
- Agent 双形态和富工具轨迹；由 P3 完成。
- 自动执行 Git 提交命令。
