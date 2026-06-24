# Codex → Pi 知识同步索引

> **Purpose**: 本目录沉淀开发者从 Codex 迁移到 Pi 作为主力 AI 编码工具所需的桥接文档。让后续 Pi session 能无缝继承 Codex 时期建立的项目知识、工作流适配点与规范。配套的 `.trellis/spec/guides/` 下两份平台无关文档作为共享引用。

---

## 目录文档

| 文档 | 一句话说明 |
| --- | --- |
| [`./workflow-adaptation.md`](./workflow-adaptation.md) | **核心适配文档**。Codex inline ↔ Pi sub-agent 全流程对照表（dispatch_mode、Phase 1.3 jsonl、Phase 2.1/2.2、Phase 3.4 commit、workflow-state 块、派发协议）+ B3 workflow-state 校验结论。 |
| [`./platform-integration.md`](./platform-integration.md) | 平台集成机制对照表（`.codex/` hooks+toml vs `.pi/` extensions+md）+ D1 Pi 扩展审查 + D2 Pi agent 审查结论。 |
| [`./runtime-migration.md`](./runtime-migration.md) | 运行时会话迁移：`.runtime/sessions/codex_*.json` 残留指针处理、Pi context key 解析（`PI_SESSION_ID` vs `CODEX_SESSION_ID`）、清理策略、新 Pi session 起始无任务的原因。 |
| [`./task-conventions.md`](./task-conventions.md) | 任务约定对齐：Codex inline 跳过 Phase 1.3 jsonl 策展 vs Pi 必需 jsonl 策展，及后续 Pi 任务 jsonl 策展规范。 |

## 共享引用（`.trellis/spec/guides/`，平台无关）

| 文档 | 一句话说明 |
| --- | --- |
| `.trellis/spec/guides/project-capabilities.md` | 项目能力地图：汇总 Codex 时期构建的 6 大任务集群（含 Fact Chain 子集群），每个含架构摘要、关键契约、入口文件。 |
| `.trellis/spec/guides/codex-features.md` | Codex 特性架构：Session Adapter + Turn Event Parser 的架构、数据模型、redaction 边界。 |
| `.trellis/spec/shared/contracts.md` | 共享契约（单一事实源）：所有跨 Tauri 边界模型、Codex Session Adapter Contract、Manual Review Session Contract、Git Visualization Contract。 |

---

## 推荐阅读顺序

**Pi session 首次接手本项目时**，按以下顺序读：

1. **`.trellis/spec/guides/project-capabilities.md`** —— 先建立「项目构建了什么」的全局认知。
2. **`./workflow-adaptation.md`** —— 理解 Pi 与 Codex 的工作流差异（sub-agent 派发 vs inline 直改），确认 Pi 命中 `[workflow-state:in_progress]` 而非 `-inline`。
3. **`./platform-integration.md`** —— 了解 Pi 扩展如何注入 context、subagent 工具如何派发，确认 D1/D2 审查无需改动。
4. **`./runtime-migration.md`** —— 知道 `.runtime/sessions/codex_*.json` 残留可忽略、何时可清理、为何新 session 起始无 active task。
5. **`./task-conventions.md`** —— 掌握 Pi 任务的 jsonl 策展约定（必需，区别于 Codex inline 的跳过）。

**深入某特性时**，按需读：
- 改 Codex Session Adapter / Turn Event 相关 → `.trellis/spec/guides/codex-features.md` + `.trellis/spec/shared/contracts.md` 对应契约段。
- 改跨边界模型 → `.trellis/spec/shared/contracts.md`（先改契约，再改两侧模型）。

---

## 关键结论速查

- **Pi 是 sub-agent 平台**：Phase 2 派发 `trellis-implement` / `trellis-check`，Phase 1.3 jsonl 策展必需，Phase 3.4 commit 由 main session 驱动。
- **Pi 忽略 `codex.dispatch_mode`**：该配置 Codex-only，Pi 扩展不读取；Pi 永远命中 plain `[workflow-state:*]` 块。
- **无需运行时会话迁移**：Pi 用全新 `pi_*` context key，`codex_*.json` 残留指针不被 Pi 读取，归档历史任务时顺带清理即可。
- **Pi 扩展与 agent 定义无需改动**（D1/D2 审查通过）：context 注入、subagent 派发协议、Recursion Guard 均齐备。
