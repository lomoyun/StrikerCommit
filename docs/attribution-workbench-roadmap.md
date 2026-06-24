# StrikerCommit 归因工作台方向与大任务规划

本文记录对 `docs/directions.txt` 的辩证理解，并基于该理解规划下一阶段的大任务。当前阶段只规划大方向，不进入具体实现。

## 1. 核心判断

`docs/directions.txt` 的主判断是成立的：

> 当前问题不是 Overview / Session / Changes 三个工作区划分错了，而是三个工作区之间的“边”还没有产品化。

StrikerCommit 的主线不是简单展示三个页面，而是要把 AI Agent 的意图链和 Git 的结果链接起来：

```text
Git Repo -> Session -> Turn -> File -> Diff / Risk / Commit
```

用户审查 AI Coding 结果时，真正关心的是：

```text
Agent 为什么做
  -> 哪个 Turn 做
  -> 改了哪个文件
  -> 产生什么 Diff
  -> 应该进哪个 Commit
  -> 是否可以安全提交
```

因此，产品价值不在于堆更多面板，而在于把这些对象之间的归属关系做成可点击、可解释、可决策的证据链。

## 2. 对 Claude 方向文档的判断

### 2.1 我认同的部分

第一，三大工作区不应该合并。

Overview / Session / Changes 的粒度划分是合理的：

- Overview：建立全局认知。
- Session：复盘 Agent 执行过程。
- Changes：审查 Git 结果并准备提交。

问题不是页面多，而是跨页面上下文没有被保留。正确方向是让用户在三个工作区之间“换视角看同一个对象”，而不是每次切换都重新定位。

第二，真正断裂的是三条跨工作区的边：

```text
E4: Session File -> Changes Commit Plan
E5: Changes File -> Session Turn
E6: Commit / Commit Plan -> Agent 行为
```

其中最关键的是 E4：File -> Commit。它直接把“看 Diff”推进到“做提交决策”。

第三，Commit Panel 应该从单个 message 升级为 Commit Plan。

真正有价值的不是生成一句 commit message，而是给出：

- 建议拆成几个 commit。
- 每个 commit 包含哪些文件。
- 为什么这么切。
- 哪些文件默认排除。
- 哪些文件高风险，需要单独处理。
- 生成可复制的 `git add` / `git commit` 命令序列。

第四，“证据分级”应该成为产品叙事。

StrikerCommit 不应该假装知道一切，而应该明确标注证据等级：

```text
Scanned  : 导入或扫描时发现
Captured : 快照捕获时确认
Assigned : 用户人工指定
```

产品主张可以总结为：

> StrikerCommit shows you the evidence. It never invents the conclusion.

中文可以表达为：

> StrikerCommit 只呈现证据，从不替你编造结论。

### 2.2 我需要修正的部分

第一，`Turn = 一个逻辑 commit` 只能作为启发式，不能作为事实。

现实中可能出现：

- 一个 Turn 做了多个逻辑修改。
- 多个 Turn 才完成一个功能。
- 一个 Turn 只是修复前一个 Turn 的问题。
- 一个 Turn 同时改 core / tests / config。
- 用户中途插入新需求。

所以更准确的表达是：

```text
Turn 提供一个候选提交边界，而不是最终提交事实。
```

第二，`File -> Commit` 在真实提交前只能叫 Proposal。

在 UI 上不应该写：

```text
will commit in: feat/auth
```

更稳妥的表达是：

```text
Suggested for: feat/auth
Planned commit: feat/auth
Proposed group: feat/auth
```

除非后端已经持久化了真实 commit hash 和 session/turn 归因，否则不能把 proposal 渲染成历史事实。

第三，已有 Git commit 到 Agent 行为的反向关系必须分级。

如果 commit 是由 StrikerCommit 的 Commit Plan 产生并记录的，可以标记为 Known attribution。

如果只是根据文件集合、时间、branch、turn 变更做推断，只能标记为 Inferred attribution。

## 3. 产品定义修正

StrikerCommit 不应该只是 AI Coding 后的 Diff 查看器，而应该成为：

> AI Coding 结果的归因与提交决策工作台。

它要回答的问题不是“文件改了什么”，而是：

```text
这个变化是谁导致的？
证据是什么？
置信度是多少？
风险是什么？
应该如何进入提交？
用户下一步该怎么决策？
```

普通 Git 工具展示结果：

```text
文件 A 改了。
```

StrikerCommit 应该展示归因：

```text
文件 A 在 Turn 07 被修改。
原因是用户要求修复权限校验。
Agent 调用了这些工具。
这个修改影响 core logic。
建议进入 feat: fix permission validation。
风险是缺少空值测试。
证据等级是 Captured。
```

核心对象不只是 Session、Turn、File、Commit，而是：

```text
Attribution
```

也就是“归因”。

## 4. 下一阶段大任务规划

以下是待确认的大任务。确认后再拆成更小的可执行 task。

### Task 1: 全局 Review Context 与深链基础

目标：让选中态从页面级状态升级为产品级状态。

规划内容：

- 定义全局审查上下文：

```ts
interface ReviewContext {
  view: "overview" | "session" | "changes";
  sessionId?: string;
  turnId?: string;
  filePath?: string;
  commitPlanId?: string;
}
```

- 支持 URL query 或本地持久化恢复当前审查对象。
- 从 Session 切到 Changes 时，保留当前 Turn / File 上下文。
- 从 Changes 切回 Session 时，定位并高亮来源 Turn。

验收方向：

- 用户选中 Turn 后切换视图，不丢上下文。
- 用户选中文件后切换视图，Changes / Session 能围绕同一文件展开。
- 页面刷新后能恢复当前审查对象。

### Task 2: Turn / File / Commit 的可点击归属引用

目标：把跨工作区的断裂边做成可点击对象。

规划内容：

- Changes 文件项显示来源 Turn chip，点击跳转 Session 对应 Turn。
- Session 文件项显示 Proposed Commit chip，点击跳转 Changes 对应 Commit Proposal。
- Commit Proposal 显示来源 Turn / 文件列表，点击可以回到 Session 或 Diff。
- Overview 关系节点支持跳转到对应 Session / Turn / File。

验收方向：

- E4：Session File -> Changes Commit Proposal 可跳转。
- E5：Changes File -> Session Turn 可跳转。
- E6：Commit Proposal -> Agent Turn 行为可跳转。
- 跳转后目标对象有明确高亮。

### Task 3: Commit Plan Proposal 模型

目标：把 Commit Panel 从单个 message 生成器升级为提交切分提案。

规划内容：

- 基于当前文件、Turn 归属、影响分组、风险和 Git 状态生成 Commit Proposal。
- Proposal 字段建议：

```ts
interface CommitProposal {
  id: string;
  type: "feat" | "fix" | "test" | "docs" | "chore" | "refactor";
  message: string;
  files: string[];
  sourceTurnIds: string[];
  reason: string;
  confidence: "low" | "medium" | "high";
  evidenceLevel: "scanned" | "captured" | "assigned" | "inferred";
}
```

- 默认排除 debug / temp / untracked 风险文件。
- 高风险文件建议单独 proposal。
- 提供复制单个 proposal 或复制全部 git 命令序列。

验收方向：

- Commit Panel 能展示多个提交提案。
- 每个提案有文件、来源 Turn、理由和置信度。
- 用户能看出哪些文件被排除，以及为什么排除。
- 不自动执行真实 Git commit。

### Task 4: 证据等级与信任语言统一

目标：把 Weak / Captured / Manual 这类内部概念转成用户能理解的信任标签。

规划内容：

- 统一对外标签：

```text
Scanned  : 扫描发现
Captured : 捕获快照
Assigned : 人工指定
Inferred : 系统推断
Known    : 已记录事实
```

- 每个标签都说明：

```text
它证明了什么
它没有证明什么
用户下一步能做什么
```

- Git Binding、Commit Proposal、Turn/File 归因统一使用这套语言。

验收方向：

- UI 不再混用 binding / link / relation 等不同术语。
- Assigned 不被渲染成 Git 历史事实。
- 不确定状态提供行动入口，而不是只显示警告。

### Task 5: Overview 关系总览升级为导航器

目标：让 Overview 的 Git -> Session -> Turn -> File 关系图从静态示意变成入口。

规划内容：

- Git 节点点击进入 Git/Changes 相关视图。
- Session 节点点击进入 Session Header。
- Turn 节点点击进入 Session 对应 Turn。
- File 节点点击进入 Changes 或 Session Diff。
- Overview 文件影响区域改为只读热力概览，不承载完整文件操作。

验收方向：

- Overview 可以从任意节点跳进具体审查对象。
- Overview 不重复 Session 的交互文件列表职责。
- 用户能从全局图理解并进入 Git / Session / Turn / File。

### Task 6: 归因数据的持久化边界设计

目标：明确哪些归因只是本地 UI 状态，哪些需要后端持久化。

规划内容：

- 区分三类数据：

```text
UI preference       : 面板尺寸、展开状态、当前选中对象
Workspace relation  : Session assigned branch、Commit Proposal 人工调整
Historical evidence : 真实捕获的 snapshot、turn、diff、commit hash
```

- 为 Session -> Branch 的 Assigned 关系设计后端持久化方案。
- 为 Commit Proposal 的人工调整设计持久化方案。
- 保持真实 Git 历史和工作台关系的边界清晰。

验收方向：

- 不再依赖 localStorage 保存关键归因关系。
- 后端数据模型能表达 Assigned / Captured / Inferred。
- UI 能清楚区分事实、推断和人工指定。

## 5. 推荐执行顺序

建议顺序如下：

```text
Task 1 全局 Review Context
  -> Task 2 可点击归属引用
  -> Task 3 Commit Plan Proposal
  -> Task 4 证据等级统一
  -> Task 5 Overview 导航器
  -> Task 6 后端持久化边界
```

如果只做一个最有价值的切入点，优先做：

```text
Task 2 + Task 3 的最小闭环：
Session File -> Commit Proposal -> Changes File -> Session Turn
```

原因是 File -> Commit 这条边同时连接：

- 信息架构的断点。
- Commit 切分的输入。
- 证据分级的展示面。

## 6. 暂不做的事情

下一阶段不建议优先做：

- 自动执行 `git commit`。
- 自动 stage / discard 文件。
- 用 LLM 直接决定最终 commit 切分。
- 把推断关系渲染成历史事实。
- 为了做图而引入复杂节点网络。
- 把 Overview / Session / Changes 合并回一个大页面。

## 7. 决策请求

请先确认大方向：

1. 是否认可 StrikerCommit 下一阶段聚焦“归因与提交决策工作台”。
2. 是否优先打通 `Session File -> Commit Proposal -> Changes File -> Session Turn` 这条闭环。
3. Commit Panel 是否从单 message 升级为多 Commit Proposal。
4. 证据语言是否统一为 `Scanned / Captured / Assigned / Inferred / Known`。

确认后，再把每个大任务拆成具体开发 task。

## 8. 大任务子任务拆分

本节把第 4 节的大任务拆成可执行子任务。当前仍属于规划阶段，待确认后再转成 Trellis task 或具体开发工单。

### Task 1 子任务: 全局 Review Context 与深链基础

目标：建立跨 Overview / Session / Changes 的统一审查上下文，让用户切换视图时仍然围绕同一个 Session / Turn / File / Commit Proposal 工作。

#### Task 1.1 定义 ReviewContext 数据结构

内容：

- 定义 `ReviewContext` 类型。
- 明确 `sessionId`、`turnId`、`filePath`、`commitProposalId` 的可选关系。
- 约定缺省值和非法组合处理方式。

产出：

- `ReviewContext` 类型定义。
- 选择状态的派生 helper。

验收：

- 可以表达“当前只选中 Session”。
- 可以表达“当前选中某个 Turn”。
- 可以表达“当前选中某个文件”。
- 可以表达“当前选中某个 Commit Proposal”。

#### Task 1.2 建立 URL query 与本地状态同步

内容：

- 将 `view`、`sessionId`、`turnId`、`filePath`、`commitProposalId` 写入 URL query 或可恢复状态。
- 页面刷新后恢复上下文。
- 处理不存在对象的降级逻辑。

产出：

- query encode / decode helper。
- context restore 逻辑。

验收：

- 刷新页面后仍能回到相同视图。
- 刷新页面后尽量恢复选中的 Session / Turn / File。
- 如果对象不存在，降级到最近可用对象，不空白卡死。

#### Task 1.3 将现有 selectedTurn / selectedFile 收敛到 ReviewContext

内容：

- 梳理当前 `selectedTurnId`、`selectedFilePath`、`view` 的来源。
- 让 Session 与 Changes 使用同一份上下文。
- 保留局部 UI 状态，如面板大小、折叠状态。

产出：

- ReviewContext hook 或 reducer。
- 视图切换时的上下文保持逻辑。

验收：

- Session 选中 Turn 后切到 Changes，Changes 能高亮或过滤该 Turn 的文件。
- Changes 选中文件后切回 Session，Session 能定位相关 Turn / File。

#### Task 1.4 实现跨视图高亮协议

内容：

- 约定目标对象跳转后的高亮样式和持续时间。
- 支持 Turn、File、Commit Proposal 三类高亮。
- 高亮不改变真实选择状态时要避免误导。

产出：

- highlight state。
- 高亮 class / token。

验收：

- 从链接跳转后目标对象明显可见。
- 高亮不会长期污染普通选中态。

### Task 2 子任务: Turn / File / Commit 的可点击归属引用

目标：把 E4 / E5 / E6 三条断裂边做成可点击对象。

#### Task 2.1 Changes 文件项增加来源 Turn 链接

内容：

- 将 Changes 文件项中已有的来源 Turn 文本改成可点击 chip。
- 点击后跳到 Session 视图，并定位对应 Turn。
- 多个 Turn 修改同一文件时显示 Turn 列表或聚合入口。

产出：

- `SourceTurnChip` 或等价组件。
- `goToTurn(turnId, filePath)` 行为。

验收：

- Changes 中点击 Turn chip 能进入 Session 对应 Turn。
- 多来源 Turn 不会挤爆文件卡片。

#### Task 2.2 Session 文件项增加 Commit Proposal 链接

内容：

- 在 Session scoped file list 中显示该文件建议进入的 Commit Proposal。
- 点击跳到 Changes 对应 proposal。
- Proposal 尚未生成时显示 `No proposal yet` 或触发生成入口。

产出：

- `ProposedCommitChip` 组件。
- file path -> proposal id 映射 helper。

验收：

- Session 文件可以跳到 Changes 对应 Commit Proposal。
- 没有 proposal 时不显示虚假归属。

#### Task 2.3 Commit Proposal 增加来源 Turn / 文件反向链接

内容：

- 每个 Commit Proposal 展示 source turns。
- 点击 source turn 跳回 Session。
- 点击文件跳到 Diff Viewer 并高亮文件。

产出：

- Proposal source section。
- proposal -> turn / file navigation。

验收：

- 用户可以从 Commit Proposal 回溯到 Agent 行为。
- 用户可以从 Commit Proposal 进入文件 Diff。

#### Task 2.4 Overview 关系节点支持深链跳转

内容：

- Git / Session / Turn / File 节点改为可点击。
- 点击后进入对应视图和对象。
- 保持 Overview 自身为全局导航器，不承载深度审查。

产出：

- relationship node click handlers。
- Overview -> context navigation。

验收：

- Overview 的关系总览不再只是静态图。
- 从任意节点能进入对应审查位置。

### Task 3 子任务: Commit Plan Proposal 模型

目标：把 Commit Panel 从单 message 升级为多 Commit Proposal 提案栈。

#### Task 3.1 定义 CommitProposal 前端模型

内容：

- 定义 `CommitProposal`、`ExcludedFileProposal`、`CommitPlanDraft` 类型。
- 明确 proposal id、文件列表、来源 Turn、理由、置信度、证据等级。
- 明确 proposal 与真实 Git commit 的边界。

产出：

- proposal model 文件。
- 类型单元测试。

验收：

- Commit Proposal 可以表达多提交计划。
- Excluded files 被独立表达，不混进普通 proposal。

#### Task 3.2 实现启发式 proposal 生成器

内容：

- 输入：review files、turns、risk、cleanup、git status。
- 主轴：Turn 归属。
- 副轴：Core / Tests / Config / Docs / Debug / Temp 分组。
- 规则：debug/temp/untracked 默认排除，高风险文件建议拆分。

产出：

- `buildCommitProposals()` 纯函数。
- 模型测试覆盖常见拆分场景。

验收：

- Core + Tests 能生成合理 proposal。
- Config / Docs 能拆成独立 proposal。
- Debug / Temp / Untracked 默认进入 excluded。
- 每个 proposal 有 reason 和 confidence。

#### Task 3.3 Commit Panel 改为 Proposal Stack

内容：

- 用 proposal stack 替代单一 message 卡。
- 每个 proposal 显示 message、files、source turns、reason、confidence。
- Excluded files 区域显示排除原因和下一步动作。

产出：

- Commit Plan Panel UI。
- Proposal item 组件。

验收：

- 用户一眼能看到建议拆成几个 commit。
- 用户能看到每个 commit 为什么这么切。
- 排除项不会被误认为将被提交。

#### Task 3.4 支持复制 proposal 和 git 命令序列

内容：

- 复制单个 proposal 文案。
- 复制全部 proposal。
- 复制保守的 `git add <files>` + `git commit -m <message>` 命令序列。
- 路径需要处理空格和特殊字符。

产出：

- command serialization helper。
- copy actions。

验收：

- 复制结果可读。
- 不自动执行真实 Git 命令。

#### Task 3.5 支持最小人工调整

内容：

- 第一阶段只支持 include / exclude 和编辑 message。
- 文件拖拽重组后置，不放入第一批实现。
- 人工调整要标记为 Assigned。

产出：

- message edit state。
- include / exclude state。

验收：

- 用户能修改 proposal message。
- 用户能把文件从 proposal 中排除。
- 人工调整不会被展示成系统事实。

### Task 4 子任务: 证据等级与信任语言统一

目标：将证据来源统一为用户可理解、可操作的信任标签。

#### Task 4.1 定义 EvidenceLevel 词汇表

内容：

- 定义 `Scanned / Captured / Assigned / Inferred / Known`。
- 每个等级包含 label、description、proves、doesNotProve、nextAction。
- 明确内部状态到对外标签的映射。

产出：

- evidence model。
- copy dictionary。

验收：

- Git Binding、Commit Proposal、Turn/File attribution 可共用同一套证据语言。

#### Task 4.2 替换现有 Git Binding 文案

内容：

- 将 weak/captured/manual 的显示文案改为 Scanned/Captured/Assigned。
- 保留内部强度也可以，但 UI 不再暴露 weak/manual binding 这类工程术语。
- Assigned 需要明确“不代表 Git 历史事实”。

产出：

- GitBindingPanel 文案更新。
- 对应测试更新。

验收：

- UI 语言一致。
- 用户能理解当前关系的可信度。

#### Task 4.3 为 Commit Proposal 增加 evidence badge

内容：

- Proposal 显示证据等级。
- Inferred 和 Assigned 的视觉强度低于 Known。
- 每个 proposal 的 reason 解释证据来源。

产出：

- EvidenceBadge 组件。
- proposal evidence rendering。

验收：

- 用户不会把推断 proposal 当作真实 commit 记录。

#### Task 4.4 统一不确定状态的行动入口

内容：

- 不确定状态不只显示 warning，而要给出动作。
- 示例：`We can't confirm this ran on main. Assign branch?`
- Excluded files 需要提供 `discard / include anyway` 方向。

产出：

- uncertainty copy pattern。
- action surface。

验收：

- 不确定性变成用户决策入口。
- 错误、未知、推断状态不会只停留在提示文本。

### Task 5 子任务: Overview 关系总览升级为导航器

目标：让 Overview 成为全局关系入口，而不是静态展示。

#### Task 5.1 重构 RelationshipOverview 的节点数据

内容：

- 每个节点带 type、id、label、count、risk、target context。
- 节点不直接写死 UI 跳转，而是返回 ReviewContext。

产出：

- relationship node view model。

验收：

- Git / Session / Turn / File 节点都能生成跳转上下文。

#### Task 5.2 Overview 文件影响改为热力概览

内容：

- Overview 不再复制 Session 的交互文件列表职责。
- 只展示分组数量、风险状态、代表文件。
- 点击分组跳转到 Changes 或 Session scoped files。

产出：

- file impact heatmap。
- group -> context navigation。

验收：

- Overview 更像 cockpit，而不是第二个文件操作区。

#### Task 5.3 关系节点跳转与高亮

内容：

- 点击 Session 节点进入 Session Header。
- 点击 Turn 节点进入 Session Turn。
- 点击 File 节点进入文件 Diff 或 Changes 文件列表。
- 点击 Git 节点进入 Changes/Git Tree。

产出：

- relationship navigation handlers。

验收：

- Overview 可以从任意节点进入具体审查对象。

#### Task 5.4 Overview 与全局 ReviewContext 对齐

内容：

- Overview 根据当前 ReviewContext 高亮正在审查的 Session / Turn / File。
- 从 Session / Changes 回到 Overview 时，关系图能反映当前对象。

产出：

- context-aware relationship overview。

验收：

- Overview 不只是入口，也能显示当前审查位置。

### Task 6 子任务: 归因数据的持久化边界设计

目标：明确本地状态、工作台关系和历史证据的边界，为后端持久化做准备。

#### Task 6.1 归因数据分类设计

内容：

- 梳理当前 localStorage 中保存的状态。
- 标记哪些是 UI preference。
- 标记哪些是 workspace relation。
- 标记哪些是 historical evidence。

产出：

- attribution persistence design note。

验收：

- 团队能明确哪些数据不能长期只放 localStorage。

#### Task 6.2 Session -> Branch Assigned 关系持久化方案

内容：

- 设计 session branch assignment 的后端字段或表。
- 包含 sessionId、branch、headCommit、assignedAt、assignedBy、note。
- 保留 captured/scanned evidence 不被覆盖。

产出：

- 数据模型草案。
- API/command 草案。

验收：

- Assigned branch 可以跨刷新、跨设备保留。
- Assigned 不覆盖 Captured 历史事实。

#### Task 6.3 Commit Proposal 人工调整持久化方案

内容：

- 设计 proposal draft 保存方式。
- 保存用户编辑的 message、include/exclude、proposal grouping。
- 记录 proposal 是 generated 还是 assigned。

产出：

- proposal draft persistence design。

验收：

- 用户调整后的 Commit Plan 不会刷新丢失。
- 系统能区分自动生成和人工调整。

#### Task 6.4 历史 commit 归因方案

内容：

- 区分 Known attribution 和 Inferred attribution。
- Known 来自工具记录或显式用户确认。
- Inferred 来自文件集合、时间、branch、turn overlap。
- 不把 inferred commit 渲染成事实。

产出：

- commit attribution model 草案。

验收：

- Git Tree 中已有 commit 可以显示归因等级。
- 不能确认的关系会明确标注为推断。

## 9. 首批建议落地范围

建议第一批只做一个最小闭环，不同时开启全部任务。

首批范围：

```text
Task 1.1 ReviewContext 类型
Task 1.2 URL/query 恢复
Task 2.1 Changes 文件 -> Session Turn
Task 2.2 Session 文件 -> Commit Proposal
Task 3.1 CommitProposal 模型
Task 3.2 启发式 proposal 生成器
Task 3.3 Commit Panel proposal stack
Task 4.1 EvidenceLevel 词汇表
Task 4.3 Proposal evidence badge
```

首批不做：

- 文件拖拽重组。
- 后端持久化。
- 自动执行 Git 命令。
- Git Tree 历史 commit 的复杂反向推断。
- Overview 大规模重构。

首批目标：

```text
用户能从 Session 的某个文件看到它建议进入哪个 Commit Proposal；
能跳到 Changes 查看该 Proposal；
能从 Changes 的文件跳回来源 Turn；
能看到每个 Proposal 的理由、置信度和证据等级。
```
