# Roadmap Execution Gate

## Purpose

Every child task in this roadmap must begin with a product and code audit before implementation. The goal is to avoid writing code from an assumption that is no longer true.

## Standard Pre-Execution Gate

Before editing code or changing behavior for any child task, record these sections in that task's `info.md`:

1. Product implementation target: the user-facing workflow this task must enable.
2. Current code and feature audit: the actual files, state, UI, and tests inspected.
3. Gap assessment: each requirement marked as `implemented`, `partial`, or `missing`, with evidence.
4. Task evaluation: whether the PRD scope is still right, whether dependencies are ready, and whether the task should be split or delayed.
5. Execution decision: the exact slice to implement, fallback behavior, and what remains out of scope.
6. Verification plan: the commands and manual smoke checks needed for that slice.

## Rules

- Do not start by directly writing code.
- If the current code already implements the target, convert the task to verification and cleanup instead of adding duplicate UI.
- If the current gap is different from the PRD assumption, update the PRD or ask for confirmation before implementation.
- If a dependency is missing, implement only a safe bridge or stop at design; do not fake completed attribution.
- Keep facts, inference, proposals, and manual assignments visually and semantically separate.

## Child Task Gate Status

- `06-23-attribution-review-context`: gate completed for the current implementation slice.
- `06-23-attribution-clickable-links`: gate template created; actual audit required before implementation.
- `06-23-attribution-commit-proposals`: gate template created; actual audit required before implementation.
- `06-23-attribution-evidence-language`: gate template created; actual audit required before implementation.
- `06-23-attribution-overview-navigator`: gate template created; actual audit required before implementation.
- `06-23-attribution-persistence-boundaries`: gate template created; actual audit required before implementation.

