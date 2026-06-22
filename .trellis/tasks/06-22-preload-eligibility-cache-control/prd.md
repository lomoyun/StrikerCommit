# Add Preload Eligibility And Cache Control

## Goal

Make background preload selective and memory-safe.

## Required Changes

- Define file eligibility rules for background preload.
- Skip binary, large, log, generated, temporary, and low-value untracked files.
- Prefer current Turn task/core files with small diff stats.
- Add cache cleanup when switching repository or after cache size exceeds a limit.
- Preserve recently used diffs for fast back-navigation.

## Acceptance Criteria

- Background preload does not fetch obvious large or low-value file diffs.
- Long review sessions do not grow diff cache without bounds.
- User-selected files can still be loaded manually even if they are not preload-eligible.

## Validation

- Pure tests for preload eligibility.
- Pure tests for cache pruning behavior.
