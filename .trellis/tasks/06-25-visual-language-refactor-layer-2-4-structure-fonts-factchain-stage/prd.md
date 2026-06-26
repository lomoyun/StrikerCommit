# 视觉语言重构 Layer 2-4 — 结构去框 / 字体纪律 / Fact Chain 证据舞台

## Goal

承接 Layer 0+1(调色板 + 语义重映射已完成)的视觉语言重构,完成剩余三层:
- **Layer 2**:去卡片墙,改明度分层;选中态从 accent(青绿)改为中性 `--selected` 明度(解决 Layer 0+1 遗留的"青绿承担普通选中"中间态)。
- **Layer 3**:Git 数据(branch/commit hash/文件路径/增删)全部 `font-mono`。
- **Layer 4**:Fact Chain 从数据面板升级为"证据舞台"——默认安静,仅交互/实时事件时 glow。

目标产品性格:Developer Evidence Workspace——安静、精密、可信;青绿=Agent、琥珀=人工、珊瑚红=风险;普通信息克制,只有 Fact Chain 和实时状态释放光效。

## What I already know

### Layer 0+1 已完成(本任务前置)
- `globals.css`:dark 背景四级明度(`--background`/`--panel`/`--subtle`/`--selected`),`--teal`(Agent)、`--amber`(人工)、`--accent` 蓝→青绿。
- `tailwind.config.ts`:`teal`/`amber`/`selected` 已接入。
- 语义重映射:`assigned`/`manual`/`edited`/`proposal` → amber;`captured`/`Reviewing`/turn 节点 → accent(teal);diff 新增 → teal。
- **遗留中间态**:选中态仍用 accent(=青绿),这正是用户意见第 1 条警告的问题,Layer 2 解决。

### Layer 2 现状(已摸清)
- **卡片墙密度**:80 处 `rounded-(lg|xl|md) border border-border` 跨 20 文件。Top:V2ReviewWorkspace(12)、WorkspaceOverview(11)、WorkspaceChanges(10)、V2InsightRail(8)、V2TopBar(8)。
- **选中态用 accent**:25+ 处,分两类——纯选中态(SessionListItem 左侧条、V2TopBar nav tab、V2TurnTimeline filter/turn、WorkspaceOverview changedOnly/turn、V2ScopedDiffPane 文件、ContextPackDock chip)该改 `--selected`;语义态(StatusBadge primary、FactChain node active、evidence)保留 accent。
- **`bg-selected` 零引用**:Layer 0 定义了 token 但未用,Layer 2 接线。
- **hover 已走明度**:`hover:bg-muted` 46 处,Layer 2 扩展此模式到选中态。
- **难点**:同一 `bg-accent/10 text-accent` 在 nav tab 是"选中"、在 evidence 是"语义",需逐处区分。

### Layer 3 现状
- `font-mono` 已部分用:WorkspaceOverview(10)、WorkspaceChanges(7)、V2ReviewWorkspace(6)、GitContextPanels(6)。
- 缺口:session 卡的 branch/commit、顶栏 HeaderMetricCard 的值、活动流的时间/统计。

### Layer 4 现状
- FactChain 的 `active/connected/dimmed` 关联链高亮逻辑**已存在**(`factChainGraphPresenter.ts`)。
- 节点 tone:git=success、turn=primary(teal)、file=purple、proposal=amber。
- **glow/动画未实现**:当前 node.active 仅 `shadow-[0_0_0_1px...]` 微描边,无发光/呼吸。
- 事件触发(live turn 到达、hover 链路、assigned 确认、新 proposal、风险变化)未实现。

## Assumptions (temporary)

- Layer 2-4 各自独立成 PR,Layer 2 先行(它是选中态中间态的闭环)。
- 选中态去 accent 后,nav tab / 列表项选中改用 `bg-selected` + 极细青绿侧线(2px)保留"当前在哪"的可感知性,不全靠明度。
- Fact Chain glow 用 CSS box-shadow + transition,不引入动画库。
- 三个视图(Overview/Session/Changes)的去框策略一致,不逐视图定制。

## Open Questions

* ~~Layer 2 范围~~ → **按视图渐进,Session 视图先行**(已定)
* ~~选中态去 accent 的程度~~ → **明度(--selected) + 2px 青绿左侧线,仅选中态**(已定)
* ~~Fact Chain glow 的触发边界~~ → **hover 关联链 + Assigned 确认瞬时 + 新 Proposal 生成 + 捕获后新 turn 瞬时 glow**(Live Turn 呼吸降级为捕获后瞬时,因 turn 数据为拉取式无后端推送)(已定)
* Layer 3 是否包括非 Git 的数字(turn 数、文件数)?

## Decisions

* **Layer 2 范围**:按视图渐进。先 Session 视图完整去框 + 选中改明度,验证后再推 Overview、Changes。每视图一个 PR,中间态可控。
* **选中态视觉**:`--selected` 明度提升 + 2px 青绿(`border-l-2 border-accent`,仅选中、不 hover)侧线。导航 tab 同样明度为主,可省侧线(横向切换定位需求弱)。语义态(StatusBadge/evidence/FactChain active)保留 accent 不受影响。
* **Fact Chain glow 触发**:① hover 节点→关联链亮、其余变暗(逻辑已有,加 glow 视觉);② Assigned 确认→该节点+边瞬时琥珀 glow(接 onReviewDecisionChange);③ 新 Commit Proposal 生成→proposal 节点青绿 glow(接 commit 生成完成回调);④ 捕获/refresh 后 turnCount 增加→新 turn 节点瞬时青绿 glow(检测 prevTurnCount→currTurnCount)。默认无 glow、无动画。Live Turn 真实时呼吸需后端事件推送,本任务不做。

## Decisions

* **Layer 2 范围**:按视图渐进。先 Session 视图(V2ReviewWorkspace + WorkspaceSessionList + V2TurnTimeline + SideRail/InsightRail)完整去框 + 选中改明度,验证后再推 Overview、Changes。每视图一个 PR,中间态可控。

## Requirements

### Layer 2(按视图渐进,Session 先行)
* Session 视图(V2ReviewWorkspace / WorkspaceSessionList / V2TurnTimeline / SideRail-InsightRail):选中态(nav tab 除外)从 accent 改 `bg-selected` + 2px 青绿左侧线;语义态(StatusBadge/evidence/FactChain active)保留 accent。
* 卡片墙降密度:面板靠明度浮起(`bg-panel`/`bg-subtle`)替代 `border border-border`;行间用 `divide-y`/间距替代逐行 border。
* `bg-selected` token 接线(当前零引用)。
* 验证后推 Overview、Changes 视图,同样策略。

### Layer 3(字体纪律)
* Git 标识 + 变更统计全部 `font-mono`:顶栏 HeaderMetricCard 值、session 卡 branch/commit/time/统计、活动流统计、文件行 path/+−、Fact Chain 节点 hash/路径。
* 已用 mono 处不重复改。

### Layer 4(Fact Chain 证据舞台)
* 默认无 glow、无动画,低对比连线。
* hover 节点:关联链亮起(evidence 色:captured 青绿/assigned 琥珀/risk 珊瑚红),其余变暗(逻辑已有,加 glow)。
* Assigned 确认:瞬时琥珀 glow(接 onReviewDecisionChange)。
* 新 Proposal 生成:瞬时青绿 glow(接 commit 生成完成)。
* 捕获后 turnCount 增加:新 turn 节点瞬时青绿 glow(检测 prev→curr turnCount)。
* glow 用 CSS box-shadow + transition,不引入动画库。

## Acceptance Criteria

* [ ] Session 视图选中态不再呈青绿色(改明度+2px 侧线),语义态仍青绿
* [ ] `bg-selected` 被实际引用(>0 处)
* [ ] Session 视图卡片 border 密度下降,面板靠明度分层
* [ ] Git 标识 + 变更统计在顶栏/session 卡/文件行/活动流均为 `font-mono`
* [ ] Fact Chain 无交互时无 glow;hover 节点关联链亮起、其余变暗
* [ ] Assigned 确认 / 新 Proposal / 捕获后新 turn 触发瞬时 glow
* [ ] typecheck / lint / build 全绿,dark+light 一致
* [ ] Overview、Changes 视图随后同策略完成

## Implementation Plan (small PRs)

* **PR1 — Layer 2 Session 视图**:Session 视图去框 + 选中态改 `--selected`+侧线 + `bg-selected` 接线。验证后合并。
* **PR2 — Layer 2 Overview + Changes 视图**:同策略推其余两视图。
* **PR3 — Layer 3 字体纪律**:Git 标识 + 统计数字全 mono(跨视图批量)。
* **PR4 — Layer 4 Fact Chain 证据舞台**:hover glow + 三类瞬时 glow 触发。

## Definition of Done

* typecheck / lint / build 全绿
* dark + light 两套主题视觉一致
* 无功能/IPC 改动(纯前端样式)
* `tauri:dev` 手动验证三屏

## Out of Scope (explicit)

* Layer 0+1 的调色板与语义映射(已完成)
* IPC contract / Rust / 业务逻辑
* 组件结构重排(Layer 2 只改视觉层 className,不动布局结构)
* 引入动画/图形库

## Technical Notes

* 关键文件:globals.css(已有 `--selected`)、tailwind.config.ts(已有 `selected`)、workspace 20 个组件、FactChainGraphPanel、factChainGraphPresenter。
* 选中 vs 语义区分:语义态(StatusBadge primary/evidence/FactChain active)保留 accent;选中态(nav/list/file/chip)改 selected。
* hover 模式已建立(`hover:bg-muted`),Layer 2 扩展至 selected。
* spec 约束(`component-guidelines.md`):border radius ≤8px、语义 token、StatusBadge 走语义、不靠颜色单独表达状态。
