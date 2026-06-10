# Session Persistence Planning

## Goal

Plan the persistence model for AgentSession, GitSnapshot, ReviewSession, and review decisions so the product can later reopen previous sessions, compare before/after Git states, and safely execute controlled Git actions.

## Requirements

- Inspect existing Tauri/Rust storage patterns.
- Propose SQLite schema or JSON snapshot strategy for:
  - agent sessions
  - git snapshots
  - command runs
  - review sessions
  - review file decisions
  - commit plans
- Define migration strategy and rollback concerns.
- Define which data is immutable snapshot data vs mutable review decision state.
- Define how to handle branch/head mismatch when reopening a session.
- Produce an implementation-ready technical design.

## Acceptance Criteria

- [x] A storage design document exists under the task directory.
- [x] Design identifies tables or JSON payloads and their ownership.
- [x] Design explains before/after Git snapshot capture.
- [x] Design explains stale session detection.
- [x] Design includes migration and test plan.

## Out of Scope

- Actual persistence implementation unless separately approved.
- Real Git write operations.
- Agent hook capture implementation.
