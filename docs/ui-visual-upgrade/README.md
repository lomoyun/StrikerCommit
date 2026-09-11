# 工作台视觉升级截图

截图来自实际 Tauri / WebView2 验收。旧图与新图使用不同的隔离测试数据；模型设置采用本地夹具。

[使用与完整验收说明](../ui-visual-upgrade.md) · [离线对照画廊](index.html) · [原生验收结果](native-result.json) · [DSH 回归结果](dsh-native-result.json)

## 前后对照

| 页面 | 升级前 | 升级后 |
| --- | --- | --- |
| Task 文档 | ![旧 Task](screenshots/before-task.png) | ![新 Task](screenshots/after-task.png) |
| 对话 | ![旧对话](screenshots/before-dsh-conversation.png) | ![新对话](screenshots/after-dsh-conversation.png) |
| 提交准备 | ![旧提交准备](screenshots/before-commit-prep.png) | ![新提交准备](screenshots/after-commit-prep.png) |
| 模型设置 | ![旧模型设置](screenshots/before-models.png) | ![新模型设置](screenshots/after-models.png) |

## 浅色与暗色

| 页面 | 浅色 | 暗色 |
| --- | --- | --- |
| Task | ![浅色 Task](screenshots/after-tasks-light.png) | ![暗色 Task](screenshots/after-tasks-dark.png) |
| 对话 | ![浅色对话](screenshots/after-agent-light.png) | ![暗色对话](screenshots/after-agent-dark.png) |
| 审查 | ![浅色审查](screenshots/after-session-light.png) | ![暗色审查](screenshots/after-session-dark.png) |
| 提交准备 | ![浅色提交准备](screenshots/after-changes-light.png) | ![暗色提交准备](screenshots/after-changes-dark.png) |
| 概览 | ![浅色概览](screenshots/after-overview-light.png) | ![暗色概览](screenshots/after-overview-dark.png) |
| 设置 | ![浅色设置](screenshots/after-settings-light.png) | ![暗色设置](screenshots/after-settings-dark.png) |

## 窗口适配

- [1280×800 对话](screenshots/after-agent-1280-1.png)
- [1920×1080 对话](screenshots/after-agent-1920-1.png)
- [125% 仿真提交准备](screenshots/after-changes-1152-1.25.png)
- [150% 仿真对话](screenshots/after-agent-960-1.5.png)
- [640px 审查专项复核](screenshots/after-review-640-browser.png)
- [无项目英文暗色入口](screenshots/after-entry-en-dark.png)

缩放使用 WebView 视口与像素比例仿真，未更改 Windows 系统设置。原始完整尺寸矩阵与日志留在本机 `.tmp/ui-redesign/`，不随仓库推送。
