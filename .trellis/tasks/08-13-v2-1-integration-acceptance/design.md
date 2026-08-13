# 最终集成设计

## Acceptance Matrix

按父 PRD AC1–AC10 建立“验收项 → 子任务 → 自动检查 → 手工 Smoke → 证据位置”矩阵。自动测试不替代桌面交互验证，Smoke 不替代合同/迁移单测。

## End-to-End Scenarios

1. 未选择/错误/Demo/空仓库/真实仓库状态。
2. 导入 Codex Session，审查 Turn/File/Diff，生成和调整 Commit Plan。
3. 重启后恢复 Task/Session、人工归因、文件决定、Commit Plan 和显式 Context Pack。
4. 在上下文助手提问并切换到独立智能体工作区继续同一历史。
5. 查看只读 tool trace、证据导航、取消与错误恢复。
6. 确认所有 Git 写操作仍由用户在产品外或明确未来合同中执行。

## Change Boundary

只允许集成适配、缺陷修复、测试、规范和文档更新。发现新需求时返回对应子任务或创建后续任务，不在本任务扩张。
