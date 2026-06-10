# UI Redesign V2

## Goal

根据 `docs/UI Redesign V2.docx`，将 ADW 从偏 Git Diff 工具式布局重构为 Post-Agent Review Workspace，主流程表达为 `Activities -> Review -> Cleanup -> Commit`。

## Requirements

- 重构主布局为 Top Status Bar、Activities、Review Workspace、Insight、Collapsible Terminal。
- Activities 替代 Timeline，按任务/活动卡片展示文件数、diff 统计和状态标签。
- Review Workspace 替代 Diff Viewer，展示 Current Task Header、Task Files、Related Files、Debug Files、Temp Files、Unified/Side-by-side Diff 模式。
- Insight 替代默认 Project Tree，展示 Summary、Cleanup、Risk、Commit 四类分析区块。
- Project Tree 改为 Files Drawer，默认隐藏。
- Terminal 默认收起。
- 支持 Dark/Light theme 实时切换。
- 保留并扩展中文/English 切换。
- Web 静态预览在无 Tauri IPC 时启用 Demo Mode。
- Desktop/Tauri runtime 使用真实 repository/task/summary/cleanup/commit 数据。
- Stage/Delete/Commit/Open/Reveal 等危险或桌面动作默认只做预览确认/安全提示，不执行真实破坏性操作。

## Acceptance Criteria

- [x] Web 预览可看到完整 V2 Demo Mode 界面。
- [x] Desktop runtime 下可用真实数据展示 Activities、Review Workspace、Insight 和 Terminal。
- [x] 中英文切换覆盖 V2 主要静态文案。
- [x] Dark/Light theme 可切换。
- [x] Cleanup/Delete、Stage、Commit 不会单击执行真实危险操作。
- [x] `npm run lint`、`npm run build`、`cargo test --manifest-path src-tauri\Cargo.toml` 通过。

## Technical Approach

- 新增 V2 前端 ViewModel 层，从现有 Task/RepositoryStatus/Summary/Cleanup/Commit 数据生成 UI 所需结构。
- 新增 Demo Mode 数据源，在 browser preview 下自动展示完整样例。
- 使用现有 hooks 和 Tauri wrappers，不新增 SQLite schema，不新增真实 commit/delete/stage 后端命令。
- 通过 CSS variables 实现 theme。

## Out of Scope

- Agent hook 自动采集 command history。
- 新增 SQLite migration。
- 真实 `git add`、`git commit`、文件删除。
- 完整 Project Tree 文件系统浏览。

## Verification

- [x] `npm run lint`
- [x] `npm run build`
- [x] `cargo test --manifest-path src-tauri\Cargo.toml`
- [x] Web preview smoke：`npm run dev` + HTTP 200
- [ ] Browser screenshot/DOM automation：当前环境缺少 Playwright，未执行截图级检查。
