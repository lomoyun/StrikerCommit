# Implement AI Insight Scope Loading

## Background

AI Insight content should follow the user's current review scope. Full summaries, risks, test suggestions, commit suggestions, and prompt details should not block the first Session render.

## Goal

Load AI Insight data by explicit scope.

## Required Changes

- Define insight scopes: `session`, `turn`, `file`, and `workingTree`.
- Load insight for the active scope asynchronously.
- Keep AI Summary, Key Changes, Impact, Risk, Tests, Commit Suggestion, and Prompt as independently renderable sections.
- Keep Prompt collapsed by default and defer long prompt text until expansion when possible.
- Cache insight by scope key.

## Acceptance Criteria

- AI Insight panel shows scope-specific loading/error states.
- Switching scope does not block Session shell or Diff Viewer.
- Prompt no longer participates in first paint unless explicitly required.
- Empty insight and degraded AI states are clear.

## Validation

- `npm run lint`
- `npm run build`
- Manual scope switching across Session, Turn, file, and Working Tree.
