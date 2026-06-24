# Verify Session Progressive Loading Performance

## Background

The loading architecture should be verified with large Session data, not only normal local examples.

## Goal

Create repeatable performance and regression checks for Session progressive loading.

## Required Changes

- Prepare or document a large Session fixture/scenario:
  - 100 Sessions
  - 100 Turns in one Session
  - 500 changed files
  - large diffs
  - long prompts and AI outputs
- Measure Overview first usable render.
- Measure Session shell first usable render.
- Measure selected Turn detail load.
- Measure selected file diff load.
- Record memory and obvious UI jank observations.
- Add automated tests for pure selectors/cache key behavior where practical.

## Acceptance Criteria

- Overview first render does not wait for Session shell or deep data.
- Session first render does not wait for full diffs, full prompt, or full AI Insight.
- Deep request failures are localized and recoverable.
- Performance findings are documented in the task before completion.

## Validation

- `npm run lint`
- `npm run build`
- `npm run test:review-session`
- Manual large-session smoke test with timings recorded.
