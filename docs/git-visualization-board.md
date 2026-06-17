# Git Visualization Board

## 产品描述

Git Visualization Board 是 ADW 的只读 Git 工作台。它先参考 IDEA Git Log 的分支列表和提交线视图，把复杂仓库历史压缩成“先看 branch line，再按点击展开”的交互；后续再逐步叠加 GitButler 式的工作拆分能力。

当前目标不是替代完整 Git 客户端，而是让 Dashboard 用户快速理解：

- 当前有哪些 local / remote branch。
- 选中的 branch 最近发生了什么。
- 哪些 commit 是 merge commit，和分支线有什么关系。
- 当前工作区文件会被 Review / Commit 如何组织。

## 使用方式

1. 点击 `Open Project` 选择一个 Git 仓库。
2. 点击左侧 Activity Bar 的 Git 图标进入 Git Board。
3. 左侧只展示 branch line，支持搜索 local / remote branch。
4. 点击某一条 branch line 后，右侧才加载该 branch 的 commit log。
5. 右侧 Graph 列展示简化分支线；merge commit 会显示额外标记，parent 信息用于绘制分支关系。

## 本次落地能力

- `get_git_visualization` 只加载仓库概览、branch refs 和 working tree lanes，不再一次性加载全部 commit。
- 新增 `get_git_branch_log`，用户点击 branch 后按需加载该 branch 的 bounded log。
- 前端 hook 对 branch log 做内存缓存，重复点击同一 branch 不重复请求 Git。
- Git Board 保留 demo fallback：浏览器预览没有 Tauri runtime 时仍可展示示例 commit。

## 当前限制

- Graph 是 MVP 简化线图，不是完整 IDEA Git graph 算法。
- 按分支加载后，跨分支 parent 如果不在当前 bounded log 中，只能显示 merge 标记，不能完整还原远端 rail。
- 目前只读展示，不执行 checkout、merge、rebase、stage、commit、push。
- branch log 缓存在前端内存中，刷新仓库后会清空并重新按需加载。

## 下一步建议

- 增加 branch detail drawer：点击 commit 后展示 changed files、refs、parents。
- 增加对比入口：选择两个 branch 后展示 ahead / behind 和 merge base。
- 在不执行真实 Git 操作的前提下，先做 checkout / merge preview。
