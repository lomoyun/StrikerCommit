# UI 术语表 (Glossary)

> **Purpose**: Single source of truth for V2 workspace UI copy terminology (default language `zh`). Every translation in `src/lib/i18n/v2CopyZh.ts` / `v2CopyEn.ts` and every V2 model display-copy table MUST follow this glossary. When a new term appears, decide its tier here first, then apply it consistently in both dictionaries.

## Scope

- Applies to the V2 workspace UI (`V2Workbench` and descendants) and V2 model display copy.
- Default language is `zh` (`App.tsx` `readLanguagePreference()` falls back to `"zh"`).
- Legacy `copy.ts` path components are out of scope.
- Only `zh` / `en` are supported; no new languages.

## Terminology Tiers

### A 档 — 保留英文不翻 (product proper nouns / developer-common concepts)

Keep the English token verbatim. Do not translate.

- Session
- Turn
- Git
- Codex
- Diff
- base
- head

### B 档 — 翻译为中文 (translate)

| English | 中文 |
|---------|------|
| Agent | 智能体 |
| Prompt | 提示词 |
| Scope | 范围 |
| Insight | 洞察 |
| Commit | 提交 |
| Cleanup | 清理 |
| Snapshot | 快照 |
| Review | 审查 |

### C 档 — 复合术语，保留英文专名 (compound proper nouns, keep English)

- Prompt Trace
- Fact Chain
- Context Pack
- Commit Plan
- Commit Proposal
- AI Enhancement

## Product Object Boundaries

- `Task`: optional grouping of one or more Sessions. It is not a primary review timeline and does not receive a top-level navigation entry.
- `Session`: the primary review object for one auditable Agent activity.
- `Commit Plan`: the complete deterministic commit-preparation draft for the selected review scope.
- `Commit Proposal`: one candidate commit inside the Commit Plan, with message, files, source evidence, and confidence.
- `AI Enhancement`: optional inferred refinement to a deterministic Commit Plan. It never replaces local facts or the user's final decision.

Top navigation display labels are fixed as follows while internal view ids remain compatible:

| Internal id | 中文 | English |
|-------------|------|---------|
| `overview` | 概览 | Overview |
| `session` | 审查 | Review |
| `changes` | 提交准备 | Commit Prep |
| `agent` | 智能体 | Agent |

### Evidence Attribution Labels (fixed taxonomy)

The evidence source labels `Captured` / `Scanned` / `Assigned` / `Inferred` / `Known` are a fixed product taxonomy (see [Component Guidelines](./component-guidelines.md) → "Attribution Evidence Language"). Their **labels stay in English** in both `zh` and `en` dictionaries (treated as A-tier fixed terms). Their `description` / `proves` / `doesNotProve` / `nextAction` copy is translated per the B-tier rules above.

Do not render raw internal strength values (`weak`, `manual`, `captured` lowercase) directly in user-facing UI; always go through the evidence copy helpers and use the canonical label.

## Compound Word Rules

A proper noun (A/C tier) may be combined with a Chinese function word; the proper-noun part is never translated.

- "Turn Timeline" → "Turn 时间线" (Turn kept + 时间线). Both "Turn Timeline" and "Turn 时间线" are acceptable under this rule; follow the existing dictionary value.
- "Session scope" → "Session 范围" (Session kept + 范围)
- "Live Session" → "实时 Session" (Session kept + 实时)
- "Git Repository" → "Git 仓库" (Git kept + 仓库)
- "Capture Snapshot" → "捕获快照" (Snapshot B-tier → 快照 + 捕获 verb)
- "Commit Message" → "提交信息" (Commit B-tier → 提交 + 信息)

## Consistency Constraints

- The same term MUST be translated identically within the same field group. Fix existing contradictions. Example contradiction that was resolved: `review.scope.user: "用户"` vs `review.scope.agent: "Agent"` — `agent` is now "智能体" (B-tier) to match the translated `user`.
- Every `agent` field across the dictionaries MUST be "智能体" in `zh`: `review.agent`, `review.scope.agent`, `workspace.sessionHeader.agent`.
- Count labels: `turns` (Turn count) stays "Turns" (A-tier proper noun). `files` (file count) is "文件" (common noun). `commands` is "命令".

## Dictionary Maintenance

- UI copy lives in `src/lib/i18n/v2CopyZh.ts` and `src/lib/i18n/v2CopyEn.ts`. Both MUST keep identical key structure, because `V2Copy = (typeof v2Copy)[Language]` is a union of the two `as const` object types — a key present in only one side makes union access fail to type-check.
- Model display copy (e.g. `evidenceCopy`, fact-chain descriptions) is being migrated into the `models` namespace of the dictionaries so models hold only data/logic and components read `text.models.*`. See task `06-24-l10n-zh-ui-english-residue`.
- When migrating a model copy table, add the same keys to `zh` and `en` in the same commit so the union stays symmetric.
