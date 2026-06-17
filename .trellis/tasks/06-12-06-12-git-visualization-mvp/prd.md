# Git Visualization MVP

## 背景

ADW 当前已经能展示仓库状态、文件 diff、Review Activity 和 Commit Suggestion，但缺少一个专门的 Git 可视化视图。用户希望这个视图融合 IDEA Git 的清晰文件状态 / changelist 体验，以及 GitButler 的多工作方向组织方式。

## 目标

1. 做出只读 Git Board，可视化当前仓库的分支、HEAD、upstream、ahead/behind、dirty 状态。
2. 把未提交变更组织成虚拟 Changelist / Lane，帮助用户理解一次 agent session 里的多组工作。
3. 点击 Git 可视化里的文件后复用现有 diff 加载能力。
4. 不执行真实 stage、commit、push、checkout、branch 创建等 Git mutation。

## 非目标

- 不做真实 GitButler virtual branch / worktree。
- 不做拖拽重分组和持久化自定义 lane。
- 不做 stage/unstage/commit/push。
- 不做完整复杂 commit graph，只展示最近提交摘要。

## 功能范围

### Backend

- 新增只读 Git visualization service。
- 新增 Tauri command：`get_git_visualization(repository_path) -> GitVisualization`。
- 从 Git 读取：
  - branch / head / upstream / ahead / behind
  - staged / unstaged / untracked 文件状态
  - unstaged 和 staged numstat
  - 最近 30 条提交
- 生成虚拟 lanes：task / related / debug / temp / untracked / current。

### Frontend

- 增加 Git Board 视图，由左侧 Git 图标切换进入。
- Git Board 包含：
  - Repository summary
  - Virtual Changelists / Lanes
  - 最近提交 timeline
  - lane-based file board
- 点击文件复用 `onSelectFile` 打开现有 diff。
- 空态、loading、error 状态明确。

### Contracts

- Rust model、TypeScript contract、`.trellis/spec/shared/contracts.md` 同步新增 `GitVisualization` 系列模型。

## 验收标准

- 打开仓库后点击 Git 图标，可以看到 Git Board。
- Git Board 显示 branch、head、upstream/ahead/behind、dirty 状态。
- 文件按虚拟 lane 分组，并显示 status、index/worktree 状态、增删行。
- 最近提交 timeline 至少显示 short hash、subject、refs、HEAD 标识。
- 点击文件能触发现有 diff 查看。
- `cargo test --manifest-path src-tauri/Cargo.toml`、`npm run build`、`npm run lint` 通过。

## Delivery Notes

- 新增只读 Git visualization backend service 和 `get_git_visualization` Tauri command。
- 新增 `GitVisualization` / `GitLane` / `GitVisualFile` / `GitCommitNode` IPC contract，并同步 TypeScript 类型和 shared spec。
- 新增 Git Board UI：左侧 Git 图标切换进入，展示仓库摘要、虚拟 Changelists、lane 文件卡片和最近提交 timeline。
- Git Log 从线性 current-branch timeline 升级为 IDEA 风格 Branch Graph：读取 local/remote branch refs，使用 `git log --all --topo-order` 展示跨分支提交、父提交、分支标签和 HEAD。
- 文件点击复用现有 diff 加载链路，并切回 Review Workspace。
- 新增 `docs/git-visualization-board.md`，说明产品定位、使用方式、MVP 能力和限制。
- 当前仍保持只读，不执行 stage、commit、push、checkout 或真实 worktree/branch 操作。
