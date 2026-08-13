# V2.1 P0 产品可信度与概念基础

## Goal

建立 V2.1 后续工作依赖的真实数据状态、用户术语和领域边界，消除 Demo/Live 混淆与两代产品概念并存，但不删除遗留 UI。

## Requirements

- 建立未选择项目、加载中、加载失败、空仓库、真实数据、显式 Demo 六态模型。
- 浏览器预览可以默认 Demo；桌面真实仓库失败必须显示错误和恢复动作，不得回退 Demo。
- 一级导航显示“概览 / 审查 / 提交准备 / 智能体”，内部路由标识不变。
- Task 作为可选分组，Session 作为主要审查对象；不恢复独立 Task Timeline。
- 定义 Commit Plan、Commit Proposal、AI Enhancement 与人工调整的唯一术语和职责。
- 审计 Timeline/Summary/Cleanup/Commit 等遗留 UI，形成 legacy 清单和依赖规则；不删除文件。
- 更新中英文词典和相关规范，保证键结构一致。

## Acceptance Criteria

- [x] 六种工作台状态可独立触发并具有明确文案、下一步动作和测试。
- [x] 桌面仓库加载失败时不显示 Demo 仓库内容。
- [x] 一级导航显示新名称，现有 URL/query 和内部 view 值仍兼容。
- [x] Session 列表可表达可选 Task 分组，但无独立 Task 一级入口。
- [x] Commit 术语及事实/推断/人工/Proposal 边界有单一规范来源。
- [x] legacy UI 清单完成，V2.1 新代码不引用清单中的界面文件。
- [x] 类型检查、lint、build 和相关状态测试通过。

## Verification Evidence

- 六态与桌面错误回归：`npm run test:review-session`。
- 词典键对称、导航展示名与内部 `agent/session/changes/overview` 兼容：`npm run test:review-session`。
- legacy 清单：`docs/legacy-ui-boundary.md`；活动入口依赖检查：`npm run check:legacy-ui`。
- 前端门禁：`npm run typecheck`、`npm run lint`、`npm run build`。
- 回归与交互：`npm run test:session-perf`、`npm run smoke:session`。
- Smoke 截图：`research/p0-session-ui-smoke.png`。
- 全仓 `git diff --check` 仍会命中其他平台已有的 4 处尾随空格；P0 tracked 文件的 scoped diff check 与新增文件尾随空格扫描均通过。

## Dependencies

- 无 V2.1 子任务依赖；本任务必须最先完成。

## Out of Scope

- 删除遗留 UI 文件。
- 数据库迁移和关键决定持久化。
- 整体视觉改版。
- Agent 双形态实现。
