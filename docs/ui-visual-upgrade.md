# StrikerCommit 全工作台视觉与交互升级

状态：前端计划已实施，2026-09-11 完成最终验收。暖白、石墨与钴蓝覆盖 Task、对话、概览、审查、提交准备、设置和入口状态。

[前后对照与浅暗主题截图](ui-visual-upgrade/README.md) · [离线画廊](ui-visual-upgrade/index.html) · [原生验收结果](ui-visual-upgrade/native-result.json)

## 使用方式

1. 顶部选择“概览 / 工作台”。概览始终使用仓库整体信息；工作台内选择 Task 或仓库范围，再进入“目标与计划 / 对话 / 审查 / 提交准备”。旧 view、Session、Turn、文件和证据坐标继续有效。
2. Task 默认阅读 PRD，可切换 Plan；新建空任务直接编辑。阅读与编辑切换保留文本，任务清单在阅读状态只读。保存区显示未保存、保存中、已保存和磁盘版本变化；版本不一致时保留本地内容，由用户选择读取最新版本。
3. 对话左侧选择智能体及对话。输入区集中任务上下文、材料数量和模型入口，菜单提供重命名、归档恢复、模型和提示词设置。当前对话模型与新对话默认模型分开显示。
4. 向上阅读回复时，流式更新保留滚动位置；“回到最新”返回底部。Enter 发送，Shift+Enter 换行，中文输入法确认不发送。失败状态保留原因并提供重新加载入口。
5. 审查保留 Session、Turn、文件及证据来源，来源资料与上下文可展开；右侧详情默认关闭。提交准备默认显示提交计划，选择文件切换 Diff，Git 树放在可选详情中。
6. 左栏默认 240px、200–320px 可调；右栏默认 300px、260–400px 可调。支持键盘调整、折叠；窗口小于 1440px 时右栏使用抽屉，小于 1024px 时左栏也使用抽屉。设置弹窗支持 Tab 焦点限制、Escape 关闭和焦点恢复。

PRD / Plan、对话输入、活动记录、提交说明与文件范围调整保存在当前窗口内存中，按仓库及对象隔离，切换页面可恢复；关闭窗口不保留这些草稿。主题、侧栏尺寸与显示偏好可以持久化。页面导航和侧栏折叠不新建对话，也不提交业务更改。

## 视觉系统

| 用途 | 浅色 | 暗色 |
| --- | --- | --- |
| 页面 | #F6F5F2 | #191B20 |
| 内容面板 | #FFFFFF | #202329 |
| 侧栏 | #EEEDEA | #16181C |
| 正文 | #25262B | #E7E9EE |
| 辅助文字 | #60646C | #B1B5BF |
| 操作与焦点 | #315EDE | #8AA6FF |
| 成功 | #1D7549 | #73CCA0 |
| 警告 / 错误 | #946000 / #B7353B | #EDBD6E / #FF959B |

颜色统一从 globals.css 语义 token 提供，旧变量保留兼容别名。状态与 Diff 使用独立语义色；状态浅底色与面板混合，避免透明色叠在侧栏后降低对比度。普通面板不使用阴影，弹窗保留轻阴影。

系统字体 Segoe UI / Microsoft YaHei UI，代码 Cascadia Code / Consolas。界面正文 14px，文档及对话 15px / 26px，辅助信息 12px，代码 13px，主标题 22px。主控件统一圆角、焦点和禁用状态，过渡遵循 reduced-motion。

共享 Markdown 组件使用 [react-markdown](https://github.com/remarkjs/react-markdown) 与 [remark-gfm](https://github.com/remarkjs/remark-gfm)，渲染表格、列表、引用、代码块和只读清单；跳过原始 HTML，图片不自动加载，复制入口保留原文。

## 验收记录

| 检查 | 结果 |
| --- | --- |
| TypeScript / ESLint / 前端构建 | 通过 |
| Git 整理前复核：Rust / TLL / DSH | 127 / 9 / 2 项测试通过；前端类型、lint、Agent / Review / UI 回归通过 |
| 现有 Agent workspace / Review session 回归 | 通过 |
| Markdown 表格、只读清单、未闭合代码块、长代码、HTML / 图片限制 | 通过 |
| 浅暗主题文字、选中区、状态底色与主按钮 4.5:1 对比度 | 语义 token 计算通过，截图人工复核 |
| Task 创建、编辑、保存、启动、活动、上下文与版本变化保护 | 原生 Tauri 流程通过 |
| 文件显式关联、Task 提交范围与命令复制 | 原生通过；a.ts 纳入，b.ts 不自动归属，Git HEAD / index 未改变 |
| DSH 模型 / 提示词、流式回复、用量、归档与恢复 | 原生通过 |
| 中文输入、跨页草稿、提交说明保留、终态历史回载 | 原生通过 |
| 停止后继续、历史阅读不跳底、返回最新、原文复制 | 最终完整原生复测通过 |
| 主题重载、英文设置、键盘尺寸调整与弹窗焦点 | 原生通过 |
| DSH 取消 / 继续 / 确认交接 / 幂等采纳 | 独立原生 IPC 回归通过 |
| Agent / Session / Overview 浏览器交互 | 通过；另补 640px 审查筛选区不裁切检查 |
| 浅色 / 暗色五个主要页面及设置 | 实际渲染截图已保存 |
| 30 组页面 / 窗口尺寸组合 | 无页面水平溢出；长路径、Diff 和代码在所属区域滚动 |

尺寸组合覆盖五个主要页面 × 1280×800、1440×900、1920×1080、1152×720 / DPR 1.25、960×600 / DPR 1.5、640×720。125% / 150% 使用 WebView 视口和像素比例仿真，未更改 Windows 系统缩放设置。

已归档的截图与结果随 Git 提交保存在 `docs/ui-visual-upgrade/`；以下 `.tmp` 路径是本机原始验收记录，不随仓库推送。

主要证据：

- [已归档原生结果](ui-visual-upgrade/native-result.json) · [已归档 DSH 回归结果](ui-visual-upgrade/dsh-native-result.json)。
- 最终完整原生流程：`.tmp/ui-redesign/native/project-g0kamG/result.json`。
- 原生截图与主题 / 尺寸矩阵：同目录下 PNG。
- 最终窄窗口审查专项截图：`.tmp/ui-redesign/review-640-browser.png`。
- DSH 独立运行回归：`.tmp/dsh-integration/native-runs-WFOS59/result.json`。
- 前后对照旧图：`.tmp/dsh-native-smoke/project-SA9lH7/`，来自上一轮原生集成验收；测试内容与本轮不同。
- 检查日志：`.tmp/ui-redesign/*-tests.log`、`lint.log`、`typecheck.log`、`desktop-build.log`。

复现命令：

```powershell
npm run typecheck
npm run lint
npm run test:agent-workspace
npm run test:review-session
node tests/uiPresentation.test.mjs
npm run build
node scripts/agent-ui-smoke.mjs
node scripts/session-ui-smoke.mjs
node scripts/overview-ui-smoke.mjs
```

原生 UI 脚本必须先使用隔离 identifier 构建，再运行 `node scripts/ui-native-smoke.mjs`。脚本会创建自己的临时 Git 仓库与本地模型夹具，不使用用户的正常应用数据库。完成后使用正常配置重新构建桌面程序。

## 边界与已知情况

- 本轮改动限于前端展示、交互状态、主题与 Markdown 依赖、测试和局部规范。Rust、IPC、数据库 schema、.tll 业务格式保持兼容。仓库原有未提交改动保留；未执行真实项目的 Git 提交。
- 提交准备仍只生成计划与复制命令，建议验证清楚标注为未执行。未增加真实 Git 提交或自动将对话写入 PRD / Plan。
- 原生 DSH 验收使用本地协议夹具，未使用真实付费模型服务。一次中间运行在停止后的续跑阶段出现 DSH_CLOSED（`project-EIbm5y`）；最终完整复测通过。本轮补齐前端失败原因与重新加载入口，运行时断开的根因未确认，也未修改 DSH / Rust 运行时。
- Vite 保留大于 500 KiB 的主包体积提示，构建成功；本轮没有引入额外代码拆包改造。
- 桌面安装包为调试版 NSIS，保持现有产品标识与安装路径。
