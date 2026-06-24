# Codex To Pi Knowledge Sync

## 背景

开发者从 Codex 迁移到 Pi 作为主力 AI 编码工具。此前项目用 Codex 完成了大量任务（Session Adapter、Turn Events、Progressive Loading、Attribution、Fact Chain、Context Pack、Curated View、Undo 等），这些知识分散在 `.trellis/tasks/` 的 PRD 和 `.trellis/spec/` 的契约中。Pi 需要一份系统化的桥接文档，让后续 Pi session 能够无缝继承 Codex 时期建立的项目知识、工作流适配点和规范。

## 目标

1. 沉淀项目能力地图，让任何平台 AI 一读就知道项目构建了什么。
2. 文档化 Codex inline 模式 ↔ Pi sub-agent 模式的工作流差异。
3. 文档化 Codex ↔ Pi 的平台集成机制对照。
4. 文档化运行时会话迁移与任务约定差异。
5. 把 Codex 专用特性（Session Adapter、Turn Event Parser）沉淀为可被 jsonl 引用的 spec。

## 非目标

- 不迁移或重写任何已完成任务的代码。
- 不修改 Codex 时期已交付的功能实现。
- 不删除 `.codex/` 相关运行时残留（仅文档化清理策略）。
- 不为 Codex inline 模式新增功能（仅记录现状差异）。

## 交付物

### Part A — 任务迁移

- `A1` `.trellis/spec/guides/project-capabilities.md` — 项目能力地图：汇总 Codex 时期构建的 8 大任务集群，每个集群含架构摘要、关键契约、入口文件。
- `A2` `.pi/skills/trellis-meta/references/codex-to-pi/runtime-migration.md` — 运行时会话迁移：`.runtime/sessions/codex_*.json` 残留指针处理、session identity 解析差异（`CODEX_SESSION_ID` vs `PI_SESSION_ID`）。
- `A3` `.pi/skills/trellis-meta/references/codex-to-pi/task-conventions.md` — 任务约定对齐：Codex inline 跳过 Phase 1.3 jsonl 策展 vs Pi sub-agent 必需 jsonl 策展，后续 Pi 任务规范。

### Part B — 工作流适配

- `B1` `.pi/skills/trellis-meta/references/codex-to-pi/workflow-adaptation.md` — 核心适配文档：Codex inline ↔ Pi sub-agent 全流程对照表（dispatch_mode、Phase 1.3、Phase 2.1/2.2、commit 流程）。
- `B2` `.pi/skills/trellis-meta/references/codex-to-pi/platform-integration.md` — 平台集成对照：Codex `.codex/hooks/` + `.toml` vs Pi `.pi/extensions/` + `.md`。
- `B3` workflow-state 校验：核对 Pi 命中 `[workflow-state:in_progress]`（非 `-inline` 变体），确认 Pi 扩展解析的 breadcrumb 不含 Codex inline 残留。

### Part C — 规范同步

- `C1` `.trellis/spec/guides/codex-features.md` — Codex 特性架构：Session Adapter + Turn Event Parser 的架构、数据模型、redaction 边界。
- `C2` 交叉引用：在 A1 能力地图和 B1 适配文档中引用 C1 和 `contracts.md` 的 Codex 契约段。

### Part D — Pi 扩展审查

- `D1` 审查 `.pi/extensions/trellis/index.ts`：确认 session-start 注入与 subagent 工具 prompt snippet。
- `D2` 审查 `.pi/agents/*.md`：确认 Pi agent 定义与 sub-agent 派发协议一致。

### 索引

- `.pi/skills/trellis-meta/references/codex-to-pi/README.md` — codex-to-pi 目录索引。

## 验收标准

- 所有交付物文件存在且无占位符内容。
- `project-capabilities.md` 覆盖 session-overview 中列出的主要任务集群。
- `workflow-adaptation.md` 含完整的 inline ↔ sub-agent 对照表。
- `codex-features.md` 与 `contracts.md` 的 Codex 契约段一致，不矛盾。
- Pi 扩展审查（D1/D2）有明确结论：无需改动 / 需改动（附改动说明）。
- `npm run lint` 通过（若文档被 lint 覆盖）。

## 文件结构

```
.trellis/spec/guides/
  project-capabilities.md   ← A1
  codex-features.md          ← C1

.pi/skills/trellis-meta/references/codex-to-pi/
  README.md                  ← 索引
  workflow-adaptation.md     ← B1
  platform-integration.md    ← B2
  runtime-migration.md       ← A2
  task-conventions.md        ← A3
```

## 语言

中文为主，与现有 `.trellis/spec/` 和 `.pi/skills/` 文档风格一致。
