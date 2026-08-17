# P1 执行计划

1. 定义并更新 shared Commit Plan contract、Rust/TS 类型和规范。
2. 在 Rust 中实现确定性 plan service 及规则/边界测试。
3. 增加 typed Tauri command/hook，主 Changes/Prepare 流程改用新合同。
4. 收敛 ReviewContext 动作和目标高亮，补 File/Turn/Proposal 双向导航测试。
5. 调整审查默认披露层级，验证 progressive loading 不退化。
6. 接入可选 AI enhancement，保证失败/无 Key 回退到确定性计划。
7. 覆盖路径空格、特殊字符、空计划、高风险文件、多 Turn/单 Turn 场景。
8. 运行前端测试与构建、Rust 测试、session 性能测试和核心 Smoke。

## Completion Status

- [x] shared Commit Plan 合同、Rust/TypeScript 类型和规范已同步。
- [x] Rust 确定性 plan service、风险隔离、稳定 id 和边界测试已完成。
- [x] typed Tauri command 与桌面优先 Rust / 浏览器兼容 fallback 已接通。
- [x] ReviewContext、File/Turn/Proposal 双向导航沿用现有单一坐标并通过回归测试。
- [x] progressive loading 模型、性能测试和按需加载路径通过。
- [x] legacy CommitSuggestion 仅作为 Inferred 增强展示，不进入 base-plan 输入。
- [x] 路径空格、引号、反斜杠、空路径、高风险和无候选场景已覆盖。
- [x] build、lint、frontend model/perf、legacy boundary、Rust 及旗舰 Smoke 全部通过。

## Risk / Rollback

- 先并行保留旧 CommitSuggestion 路径；新计划可通过单一开关回退。
- Shared contract 变更必须同时更新 Rust、TypeScript、fixtures 和 spec。
