# 界面英文残留本地化 (L10n zh UI English Residue)

## Goal

把中文界面（默认语言 `zh`）里残留的英文 UI 文案补全为中文，消除中英混用。覆盖 V2 工作区组件 + model 文件文案表 + v2CopyZh 字典漏翻，并明确产品术语边界。

## What I already know

- 默认语言为 `zh`（`App.tsx` `readLanguagePreference()` 兜底 `"zh"`），用户默认看到中文界面。
- i18n 机制：`v2Copy = { en: v2CopyEn, zh: v2CopyZh }`，组件接收 `text: V2Copy` prop。
- 已扫描出 5 类残留（见 Technical Notes 完整清单）：
  - A. 5 个组件完全没接 i18n，硬编码英文（ContextPackDock / FactChainGraphPanel / GitBindingPanel / GitContextPanels / V2GitBoard）
  - B. 11 个已接 i18n 组件混入硬编码英文（V2AuxiliaryPanels / V2InsightRail / V2ReviewWorkspace / V2ScopedDiffPane / V2TopBar / V2TurnScopePanel / V2TurnTimeline / V2Workbench / WorkspaceChanges / WorkspaceOverview / WorkspaceSessionList）
  - C. 11 个 model 文件混入英文 UI 文案（evidenceModel / factChainModel / reviewSessionModel / commitProposalModel / turnEventModel / turnFileGroupingModel / v2Model / gitBindingModel / contextPackModel / latestTurnUndoModel / scopedDiffModel）
  - D. v2CopyZh 字典漏翻（zh 值仍是英文/半英文，且存在同字段组内不一致）
  - E. 产品术语待定边界（Session / Turn / Diff / Git / Codex / Agent / Prompt / Scope 等）

## Assumptions (temporary)

- 产品术语（Session/Turn/Git/Diff 等）倾向保留英文不翻译，与现有 v2CopyZh 部分保留做法一致（如 `sessions.title: "Session"`）。
- model 文件里的显示文案应抽离到 v2CopyZh 字典，而非留在 model 逻辑里（保持逻辑/文案分离）。
- 旧版 `copy.ts`（非 V2 路径，如 TimelinePanel/CommitPanel/SummaryPanel）不在本次范围。

## Open Questions

1. ~~[Blocking] 产品术语边界~~ → 已定（见 Terminology）
2. ~~[Preference] model 文案抽离策略~~ → 选 A（抽到 v2CopyZh 字典，逻辑/文案分离）
3. ~~[Preference] MVP 范围~~ → 选 A（全量补齐，拆多个 commit 提交）
4. ~~[Preference] 旧版 copy.ts~~ → 选 A（不纳入，保持 Out of Scope）

## Terminology (术语表)

三档策略，已与用户确认：

### A 档 — 保留英文不翻（产品专有概念 / 开发者圈普遍认知）
- Session / Turn / Git / Codex / Diff / base / head

### B 档 — 翻译为中文
- Agent → 智能体
- Prompt → 提示词
- Scope → 范围
- Insight → 洞察
- Commit → 提交
- Cleanup → 清理
- Snapshot → 快照
- Review → 审查

### C 档 — 复合术语，保留英文专名
- Prompt Trace / Fact Chain / Context Pack

### 复合词规则
专名（A/C 档）+ 中文功能词可组合，专名部分不翻译。例：
- "Turn Timeline" → 保留为 "Turn Timeline" 或 "Turn 时间线"（专名+功能词，均可，以现有字典为准）
- "Session scope" → "Session 范围"（Session 保留 + scope 翻译）

### 一致性约束
- 同一术语在同一字段组内必须统一（修复现有矛盾，如 sessions.title="Session" 但 timeline.title="Turn 时间线"）
- 此表将固化到 `.trellis/spec/frontend/glossary.md`（新建）

## Requirements (evolving)

- 默认 zh 语言下，V2 工作区界面无中英混用（除明确保留的产品术语）。
- 翻译遵循统一术语表（待 Q1 确认后固化）。
- model 显示文案与逻辑分离：model 中的文案表（如 `evidenceCopy`）抽离到 `v2CopyZh`/`v2CopyEn`，model 只留数据/逻辑，组件按 `text.xxx` 取文案，扩展 `V2Copy` 类型。

## Acceptance Criteria (evolving)

- [ ] 默认 zh 下，V2 工作区 5 个未接 i18n 组件全部接入 v2CopyZh
- [ ] 11 个已接 i18n 组件的硬编码英文全部走字典
- [ ] 11 个 model 文件 UI 文案不再硬编码英文
- [ ] v2CopyZh 字典漏翻项补齐，同字段组内术语一致
- [ ] `npm run lint` / `npm run typecheck` 通过
- [ ] 术语表记录在 spec（.trellis/spec/frontend 或 guides）

## Definition of Done

- Tests added/updated（若有文案快照）
- Lint / typecheck green
- 术语表 spec 更新
- Out of Scope 明确

## Out of Scope (explicit)

- 旧版 copy.ts 路径组件（待 Q4 确认是否纳入）→ 已确认不纳入，zh 段已翻译完整
- en 语言文案优化（仅保证现有 en 不被破坏）
- 新增语言（仅 zh/en）

## Technical Notes

### 完整残留清单

#### A. 完全没接 i18n 的组件（5 个）
- `ContextPackDock.tsx` — "Context Pack"、按钮 "Copy context"/"AGENTS.md"/"Seed"、"Remove"/"Move left/right"、"Add human note"、"Save a Turn..."、枚举直显 quality/staleness/feedback
- `FactChainGraphPanel.tsx` — "Fact Chain"、"No facts"、Legend "Captured/Scanned/Assigned/Inferred/Known"
- `GitBindingPanel.tsx` — "Git Evidence"、"Assigned branch"、"Use captured/scanned branch"、"Reset"
- `GitContextPanels.tsx` — "Git Tree"、"Repository Graph"、"Search branches"、"Local"/"Remote"、"Selected branch"、"Switch"、"No commits found."、"Loading branch log..."、"Commit message"、HEAD/current、label="Branch/HEAD/Ahead/Behind"
- `V2GitBoard.tsx` — "Git"/"Log"/"Console" tab、"Search branches"、"No branches."、"Loading branch line..."、"Graph/Commit/Author/Time" 表头、label="Branch/User/Date/Paths"

#### B. 已接 i18n 但混入硬编码英文（11 个）
- `V2AuxiliaryPanels.tsx` — "Python"、"PASSED"
- `V2InsightRail.tsx` — "Scope"、"Loading scoped insight..."
- `V2ReviewWorkspace.tsx` — "edited"、"raw order"、"Impact files"
- `V2ScopedDiffPane.tsx` — "Loading diff..."、"Click to load Diff"、"Copy Diff"
- `V2TopBar.tsx` — "More"
- `V2TurnScopePanel.tsx` — "Loading Turn detail..."、"Prompt Trace"
- `V2TurnTimeline.tsx` — "Search turns"、"loading"/"error"、"Undo planned"、"Move up/down"
- `V2Workbench.tsx` — "Drop folder to open project"
- `WorkspaceChanges.tsx` — "Commit Proposals"、"All commands"、"Copy plan"、"Commands"、"Include"、"Source: current scan"、"Source"
- `WorkspaceOverview.tsx` — "Resize Fact Chain"、"Git Graph"、"success"、"Execution Summary"
- `WorkspaceSessionList.tsx` — "Reviewing"/"Committed"/"Cleanup Needed"/"Draft"

#### C. model 文件英文 UI 文案（11 个）
- `evidenceModel.ts` — evidenceCopy 表（5 level × 5 字段）
- `factChainModel.ts` — "Commit / Proposal"、"Session"、各类对象描述句
- `reviewSessionModel.ts` — 风险提示句、commit 检查项、cleanup 状态
- `commitProposalModel.ts` — 文件决策理由句
- `turnEventModel.ts` — "User Input"/"Injected Context"/"System Prompt"/"Tool Calls" 等
- `turnFileGroupingModel.ts` — "Core Changes"/"Config"/"Generated"/"Temp / Untracked"
- `v2Model.ts` — "Reviewing"/"Committed"/"Cleanup Needed"/"Risk: High"、状态/空态文案
- `gitBindingModel.ts` / `contextPackModel.ts` / `latestTurnUndoModel.ts` / `scopedDiffModel.ts`

#### D. v2CopyZh 字典漏翻
- `workspace.nav.session: "Session"` / `changes: "Changes"`（overview 翻了，这俩没翻）
- `workspace.changes.commitPanel: "Commit Panel"` / `tests: "Tests"` / `risks: "Risks"` / `message: "Commit Message"`
- `workspace.sessionHeader.snapshot: "Capture Snapshot"`
- `workspace.timeline.commands: "commands"` / `files: "files"`
- `workspace.sessions.turns: "turns"` / `capture: "Capture Snapshot"` / `live: "Live Session"`
- `workspace.relationship.*` 全部
- `terminal.*` 大部分
- `review.scope.agent: "Agent"`（同组 user 翻了"用户"）

#### E. 产品术语候选清单
Session / Turn / Diff / Git / Codex / Agent / Prompt / Scope / base / head / Insight / Commit / Cleanup / Snapshot / Prompt Trace / Fact Chain

### i18n 机制参考
- `src/lib/i18n/v2Copy.ts` — 聚合 en/zh
- `src/lib/i18n/v2CopyEn.ts` / `v2CopyZh.ts` — 双语字典
- `src/app/App.tsx` — `v2Copy[language]` 传入 V2Workbench
- 组件 prop 形态：`text: V2Copy`
