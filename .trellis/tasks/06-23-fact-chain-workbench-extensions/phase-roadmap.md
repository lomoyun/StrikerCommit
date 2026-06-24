# Fact Chain Workbench Extensions Phase Roadmap

## 0. North Star

StrikerCommit 的下一阶段不是增加几个独立功能，而是建立一套基于事实链的工作台架构：

```text
Git -> Session -> Turn -> File -> Diff -> Commit / Proposal
```

这条链是只读事实层。用户可以编辑的只有派生层：

- 视图：Curated View、筛选、高亮、折叠。
- 引用：Context Pack item、source reference、deep link。
- 批注：human note、review annotation。
- 建议：Commit Proposal、Undo Plan、exported command。
- 标记：hidden、excluded、reverted marker、stale marker。

不得让 UI 把派生对象渲染成历史事实。

## 1. Current Implementation Audit

### 已实现

- 三大工作区：Overview / Session / Changes。
- `ReviewContext`：跨视图保存 `view/sessionId/turnId/filePath/commitProposalId`。
- Evidence 语言：`Scanned / Captured / Assigned / Inferred / Known` 基础模型。
- Commit Proposal Stack：基于 Turn / File / Risk 的前端提交提案。
- GitBindingPanel：能表达 Session 与 Branch 的证据关系。
- RelationshipOverview：Overview 中有静态关系导航节点。

### 未实现

- 没有不可变 Fact Chain 的统一 view model。
- 没有五列 DAG / Sankey 风格事实图谱。
- 没有 Context Pack 数据模型、dock、保存入口、导出和 seed。
- 没有 Curated View 数据模型、隐藏/重排/跨 Session 引用。
- 没有 Latest Turn Undo Plan、栈顶校验和 Git 命令生成器。
- 没有 Context item 的 verified / unverified / from reverted / stale 计算。

### 差距判断

现有代码解决了“跨视图选中对象”和“提交建议”的第一层问题，但还没有把事实层产品化，也没有把历史 Session 转成可复用资产。下一阶段应先固化事实链底座，再做图谱、复用、审查叙事和安全撤回。

## 2. Phase Overview

### Phase 0: Fact Chain Foundation

产品目标：定义全局不可变事实链和派生层边界，让后续图谱、Context Pack、Curated View、Undo Plan 使用同一套对象和证据语言。

用户价值：用户能相信产品没有改写历史，只是在事实之上组织视图和建议。

工程价值：避免四个功能各自定义 `Session -> Turn -> File` 关系，后续可以复用同一批 selectors 和 view models。

主要产物：

- Fact taxonomy。
- Fact chain view model。
- Evidence edge semantics。
- ReviewContext / graph node / context item 的导航契约。
- Persistence boundary design。

### Phase 1: Fact Chain Graph v1

产品目标：把 Overview 的静态关系示意升级成五列分层有向图：

```text
Git | Session | Turn | File | Commit / Proposal
```

图谱是全局理解入口、节点导航器、链路高亮器，也是后续 Context Pack 和 Curated View 的操作底座。

第一版只做 Review 模式：

- 点击节点高亮上下游链路。
- 点击节点跳转到 Session / Changes 中的对应位置。
- 边样式表达证据等级：Captured 实线、Scanned 细线、Assigned amber 虚线、Inferred 点线。
- 文件多时按 Core / Tests / Config / Docs / Debug / Other lane 折叠。
- Commit 列必须区分 Known Commit / Inferred Commit / Commit Proposal。

暂不做复杂力导向图，不做 Reuse 发光推荐。

### Phase 2: Context Pack Dock v1

产品目标：把一次性的 Agent 执行沉淀成可复用上下文资产，给下一次 Session 做 seed。

Context Pack 和 Curated View 的区别：

- Curated View 给人看，是复盘叙事。
- Context Pack 给 Agent 用，是可复用上下文。

每条 Context item 必须自带三类元数据：

- 出处：Session / Turn / File / Prompt trace 可点击追溯。
- 成色：verified / unverified / from reverted。
- 时效：引用的文件从 capture 到当前 head 是否变更。

第一版支持：

- 在 Turn、prompt trace、user input、context injection、reasoning summary、file diff 旁保存到 dock。
- Dock 中拖拽重排、移除、添加 human note。
- Copy as context。
- Export AGENTS.md snippet。
- Seed a new session 的入口先做 proposal，不直接启动新 Agent。

### Phase 3: Curated Review View v1

产品目标：允许用户在不改变原始 Session 的情况下，把多个 Session 的 Turn 引用组织成一条审查叙事。

核心原则：

- 删减 = hide from view，不是删除。
- 拼接 = 跨 Session 引用，不是复制。
- 重排 = 视图顺序，不是事实顺序。
- 所有导出和提交建议都要标注 based on curated view。

第一版支持：

- 从当前 Session 创建 Curated View。
- 隐藏 Turn，显示 `4 turns hidden` 细线。
- 跨 Session 引入 Turn，显示 `from Session-B`。
- 顶部自报：`Curated view · 7 of 11 turns · 2 sessions`。
- `View raw session` 一键回到完整事实。

### Phase 4: Latest Turn Undo Plan v1

产品目标：当用户不满意最新 Turn 时，提供一个安全、诚实、Git 原生的撤回方案。

边界：

- 只允许最新 Turn。
- 非最新 Turn 只显示 `not the latest turn`。
- 默认推荐 Hide / Exclude 这类软操作。
- 危险操作只生成命令，不自动执行。

第一版支持：

- 栈顶资格校验。
- 文件后续变更校验。
- 生成命令序列：

```bash
git stash push -m "before undo Turn XX"
git restore -- <modified-files>
git clean -f -- <added-files>
```

- 如果最新 Turn 已经进入 HEAD commit，生成 `git revert HEAD` 或 `git reset` 的保守建议，默认推荐 revert。
- 展示恢复说明：`git stash pop`。
- UI 中将 Turn 软标记为 Undo planned / hidden from view，不删除事实。

## 3. Execution Gate For Every Task

每个任务执行前必须先写入或确认以下内容：

```text
产品实现目标：
当前代码和功能是否实现：
差多少：
任务评估：
执行边界：
验收证据：
```

没有完成这一步，不进入编码。

## 4. Big Task And Subtask Breakdown

### Phase 0 Big Task: Fact Chain Foundation

#### 0.1 Fact Chain Taxonomy and Truth Boundaries

- 产品目标：定义 Fact / Derived View / Reference / Annotation / Proposal / Command Plan 的术语边界。
- 当前实现：EvidenceLevel 和 ReviewContext 已有，但没有统一事实分类。
- 差距：UI 容易把 Proposal、Assigned、Inferred 当成事实。
- 任务评估：低风险，设计和前端类型为主，是所有后续任务依赖。
- 产出：taxonomy 文档和 TypeScript 类型草案。
- 验收：文档能判断任意对象属于事实层还是派生层。

#### 0.2 Fact Chain View Model

- 产品目标：定义 `FactChainNode`、`FactChainEdge`、`FactChainGraph`。
- 当前实现：RelationshipOverview 只用局部节点配置，不是可复用图模型。
- 差距：无法支持五列布局、链路高亮、边权重和 evidence edge。
- 任务评估：中等风险，需从现有 review session / gitVisualization / commit proposal 派生。
- 产出：纯函数 selectors 和测试。
- 验收：同一输入可稳定生成 Git / Session / Turn / File / Commit 列节点和边。

#### 0.3 Fact Chain Evidence and Edge Semantics

- 产品目标：把 Captured / Scanned / Assigned / Inferred / Known 映射成边样式和用户文案。
- 当前实现：Evidence 文案存在，但没有边级视觉语义。
- 差距：图谱边可能误导用户关系强度。
- 任务评估：低风险，主要是设计 token 和 copy。
- 产出：edge style map、legend copy、测试。
- 验收：每条边都能解释“证明了什么 / 没证明什么”。

#### 0.4 Fact Chain Navigation Contract

- 产品目标：统一图谱节点、Context item、Curated turn、Commit proposal 的 deep link 行为。
- 当前实现：ReviewContext 已支持部分跳转。
- 差距：缺少统一 `FactTarget -> ReviewContext` 映射。
- 任务评估：低到中风险，不能破坏当前 selected state。
- 产出：navigation helper。
- 验收：任意节点可跳到 Overview / Session / Changes 对应对象。

#### 0.5 Fact Chain Persistence Boundary

- 产品目标：明确哪些数据存在前端偏好、哪些要后端持久化、哪些只能来自事实层。
- 当前实现：ReviewContext 在 URL/localStorage；Session/Turn 来自后端。
- 差距：Context Pack、Curated View、Undo marker 的持久化尚未定义。
- 任务评估：设计优先，不在本任务直接改数据库。
- 产出：persistence design note。
- 验收：每类数据都有 owner、source of truth、恢复策略和删除策略。

### Phase 1 Big Task: Fact Chain Graph v1

#### 1.1 Graph Data Adapter

- 产品目标：将 Phase 0 已实现的 `buildFactChainGraph()` 接入 Overview，并补齐 UI 所需的 graph view model。
- 当前实现：Fact Chain Foundation 已能从 review session 和 commit proposal 派生基础 graph；Overview 仍使用 RelationshipOverview。
- 差距：缺少 Overview 组件可直接消费的排序、列摘要、节点尺寸、文件 lane、空状态数据。
- 任务评估：中等风险，必须继续保持纯函数可测，避免在 React 渲染中推导业务规则。
- 产出：graph adapter / presenter helpers，复用 `factChainModel.ts`。
- 验收：测试覆盖基础 graph 到 Overview view model 的转换，不重复创建第二套事实链模型。

#### 1.2 Layered Graph Layout Renderer

- 产品目标：在 Overview 中渲染五列分层图。
- 当前实现：静态关系卡片。
- 差距：没有 SVG/HTML 混合边、列布局、可滚动图容器。
- 任务评估：中等风险，先做 HTML/SVG 轻量实现，不引复杂图形库。
- 产出：`FactChainGraphPanel`。
- 验收：1440/1680/1920 桌面宽度可读，节点不重叠。

#### 1.3 Graph Evidence Visual Encoding

- 产品目标：将证据等级编码到边样式。
- 当前实现：EvidenceBadge 只在面板里显示。
- 差距：图上没有实线/细线/虚线/点线和 legend。
- 任务评估：低风险，视觉 token 化。
- 产出：edge style helpers 和 legend。
- 验收：Captured / Scanned / Assigned / Inferred 可从视觉区分。

#### 1.4 Graph Node Highlight and Deep Link

- 产品目标：点击节点高亮上下游链路并跳转或定位对象。
- 当前实现：Relationship node 能跳转，但不能链路高亮。
- 差距：没有 selected node、dim unrelated、chain traversal。
- 任务评估：中等风险，需避免选中态和临时高亮混淆。
- 产出：highlight reducer / traversal helper。
- 验收：点击任意节点，相关链路亮起，其余降低视觉权重。

#### 1.5 Graph File Lane Grouping

- 产品目标：文件多时按 Core / Tests / Config / Docs / Debug / Other 折叠。
- 当前实现：Overview 文件影响已按后缀/分组展示。
- 差距：图谱 FILE 列没有 lane 聚合与展开。
- 任务评估：低到中风险，可复用 `turnFileGroupingModel`。
- 产出：lane grouping adapter。
- 验收：默认看 lane，点 Turn 或 lane 后展开对应文件束。

#### 1.6 Graph Review Mode Interactions

- 产品目标：完成 Review 模式下“能不能提交”的图谱使用路径。
- 当前实现：Overview 和 Changes/Session 有跳转，但不是图谱工作流。
- 差距：缺少从链路到 Commit Proposal / Risk 的动作入口。
- 任务评估：中等风险，动作必须只导航不执行 Git。
- 产出：Review mode toolbar / scope indicator。
- 验收：用户能从图谱定位重链、风险文件、proposal。

### Phase 2 Big Task: Context Pack Dock v1

#### 2.1 Context Pack Data Model

- 产品目标：定义可复用上下文包和 item 引用模型。
- 当前实现：无 Context Pack。
- 差距：没有 item 类型、出处、成色、时效和 human note。
- 任务评估：中等风险，先前端模型和 local draft。
- 产出：`ContextPack`, `ContextPackItem`, selectors。
- 验收：能表达 user input、context injection、prompt trace、reasoning summary、file diff、human note。

#### 2.2 Save To Context Entry Points

- 产品目标：在可复用材料旁提供 `Save to context`。
- 当前实现：Turn/prompt/file 可看，但不能沉淀。
- 差距：缺少统一保存入口和 item builder。
- 任务评估：中等风险，入口要克制，避免 UI 过载。
- 产出：star action / context item builder。
- 验收：从 Turn、prompt trace、file diff 保存后进入 dock。

#### 2.3 Context Pack Dock UI

- 产品目标：右侧常驻 dock 管理当前 Pack。
- 当前实现：右侧 AI Insight / Commit Panel，没有 Context Pack dock。
- 差距：无 pack 计数、来源聚合、拖拽重排、移除。
- 任务评估：中等风险，需考虑 Session/Changes 面板空间。
- 产出：dock panel / item card / empty state。
- 验收：显示 `4 items · 2 sessions · 1 reverted`，支持重排和移除。

#### 2.4 Context Item Provenance and Quality

- 产品目标：每条料显示出处和成色。
- 当前实现：EvidenceLevel 存在，但没有 verified/unverified/reverted。
- 差距：缺少从 commit/test/reverted 推导 item quality 的规则。
- 任务评估：中等风险，不能夸大验证程度。
- 产出：quality selector 和 copy。
- 验收：item 能显示 verified / unverified / from reverted，并可跳回原 Turn。

#### 2.5 Context Staleness Detection

- 产品目标：计算引用文件从历史 snapshot 到当前 head 是否变更。
- 当前实现：有 Git status 和 diff，但无 item stale 规则。
- 差距：无法提示 `refresh.ts changed since - may be stale`。
- 任务评估：中到高风险，需要确认后端可用数据；第一版可用文件 path + head 状态近似。
- 产出：staleness model，限制和证据说明。
- 验收：有文件来源的 item 显示 fresh / stale / unknown。

#### 2.6 Context Pack Export and Seed

- 产品目标：输出可复用上下文。
- 当前实现：无。
- 差距：不能 Copy as context / Export AGENTS.md snippet / Seed new session。
- 任务评估：中等风险，seed 第一版只生成草案，不启动 Agent。
- 产出：export serializer。
- 验收：复制内容包含出处、成色、时效，不丢诚实标记。

#### 2.7 Context Pack Feedback Loop

- 产品目标：新 Session 结束后回收 Pack 是否有用的反馈。
- 当前实现：无。
- 差距：Context Pack 不会自我进化。
- 任务评估：后置任务，依赖 seed 和 session outcome。
- 产出：feedback design / optional UI。
- 验收：能记录 useful / misleading / unused，且不伪造自动结论。

### Phase 3 Big Task: Curated Review View v1

#### 3.1 Curated View Data Model

- 产品目标：定义对事实 Turn 的有序引用视图。
- 当前实现：只有 raw Session timeline。
- 差距：不能隐藏、重排、跨 Session 引用。
- 任务评估：中等风险，必须只存 Turn refs。
- 产出：`CuratedReviewView` model。
- 验收：能表达 7 of 11 turns、2 sessions、annotations。

#### 3.2 Curated Turn Inclusion Editor

- 产品目标：隐藏、恢复、重排当前 view 中的 Turn。
- 当前实现：Turn 时间线倒序展示，但没有视图编辑。
- 差距：无法做审查叙事。
- 任务评估：中等风险，交互要和 raw Session 明确区分。
- 产出：editor controls。
- 验收：隐藏 Turn 后显示 `N turns hidden`，可展开恢复。

#### 3.3 Curated Cross Session Source Badges

- 产品目标：跨 Session 引入 Turn，并显示来源。
- 当前实现：ReviewContext 能跳 Session，但没有跨 Session 引用 view。
- 差距：拼接后看不出来源。
- 任务评估：中等风险，需 source badge 和跳转。
- 产出：`from Session-B` badge。
- 验收：外来 Turn 永远显示来源，并可回到原 Session。

#### 3.4 Curated Raw Session Toggle

- 产品目标：任何 curated view 都能回到完整 raw session。
- 当前实现：默认就是 raw session。
- 差距：进入 curated 后缺少诚实出口。
- 任务评估：低风险。
- 产出：`View raw session` action。
- 验收：一键回到原始 Session 完整时间线。

#### 3.5 Curated Downstream Disclosure

- 产品目标：基于 curated view 的导出、commit proposal、summary 必须标注来源。
- 当前实现：Commit Proposal 不知道 curated scope。
- 差距：下游会误以为看到全貌。
- 任务评估：中等风险，需要向 proposal/export 传 scope metadata。
- 产出：scope disclosure copy。
- 验收：导出内容含 `based on a curated view (7/11 turns)`。

#### 3.6 Curated View Persistence Draft

- 产品目标：定义 curated view 如何保存、恢复、删除。
- 当前实现：无。
- 差距：刷新后 view 可能丢失。
- 任务评估：第一版可 local draft，后续后端持久化。
- 产出：persistence design。
- 验收：保存策略不复制事实内容，只保存引用。

### Phase 4 Big Task: Latest Turn Undo Plan v1

#### 4.1 Latest Turn Eligibility Gate

- 产品目标：只允许最新 Turn 出现危险撤回入口。
- 当前实现：无 Undo 功能。
- 差距：无法限制用户对中间 Turn 回退。
- 任务评估：中等风险，是安全底线。
- 产出：eligibility helper。
- 验收：非最新 Turn 只显示 `not the latest turn`。

#### 4.2 Undo Impact Audit

- 产品目标：撤回前检查文件是否被后续 Turn 或用户修改。
- 当前实现：有 Turn files 和 Git status，但未用于撤回安全判断。
- 差距：无法知道撤回是否会覆盖后续工作。
- 任务评估：中到高风险；第一版保守，无法确认则阻断危险命令。
- 产出：impact audit model。
- 验收：发现后续修改时只给软操作，不给 restore 命令。

#### 4.3 Undo Git Command Generator

- 产品目标：生成 Git 原生命令，不执行。
- 当前实现：Commit Proposal 能复制命令；没有 undo 命令生成。
- 差距：不能安全撤回最新 Turn。
- 任务评估：中等风险，路径 quoting 必须正确。
- 产出：command serializer。
- 验收：modified/added/deleted/untracked 路径分别生成正确命令。

#### 4.4 Undo Confirmation UI

- 产品目标：在危险动作前给出清晰确认弹窗。
- 当前实现：无。
- 差距：用户看不到 stash 兜底、恢复方式、影响文件。
- 任务评估：中等风险，必须清楚“不自动执行”。
- 产出：modal / command copy actions。
- 验收：UI 显示 stash、restore/clean、stash pop 恢复说明。

#### 4.5 Undo Soft State and Restore Guidance

- 产品目标：撤回建议后在 UI 中标记 Turn，而不是删除事实。
- 当前实现：无。
- 差距：撤回状态容易被误解成历史被删除。
- 任务评估：低到中风险。
- 产出：soft marker and copy。
- 验收：Turn 灰掉/划线/Undo planned，但 raw facts 可展开。

#### 4.6 Undo Safety Tests

- 产品目标：为撤回规则建立测试防线。
- 当前实现：无 Undo 测试。
- 差距：风险逻辑容易回归。
- 任务评估：低风险，高价值。
- 产出：model tests。
- 验收：覆盖 latest/non-latest、modified/added/untracked、unsafe follow-up changes。

## 5. Recommended Delivery Order

```text
0.1 -> 0.2 -> 0.3 -> 0.4 -> 0.5
1.1 -> 1.2 -> 1.3 -> 1.4 -> 1.5 -> 1.6
2.1 -> 2.2 -> 2.3 -> 2.4 -> 2.5 -> 2.6 -> 2.7
3.1 -> 3.2 -> 3.3 -> 3.4 -> 3.5 -> 3.6
4.1 -> 4.2 -> 4.3 -> 4.4 -> 4.5 -> 4.6
```

如果要更快看到产品价值，推荐第一批 MVP：

```text
0.1 taxonomy
0.2 view model
1.1 graph data adapter
1.2 graph renderer
1.4 node highlight/deep link
2.1 context pack data model
2.2 save entry points
2.3 dock UI
```

原因：先让用户看清事实链，再允许用户从事实链里摘取可复用上下文。
