// Agent interaction harness: streaming LLM chat.
//
// MVP scope (PR1): pure conversation skeleton. No real LLM, no frontend,
// no SQLite. Validates the three harness primitives: LLM protocol layer,
// streaming delivery, cancellation.
//
// Coexists with the synchronous `SummaryProvider` / `CommitProvider` traits
// in `summary::provider` / `commit::provider`; this module adds a new async
// `LlmStreamer` trait and does not replace them. See
// `.trellis/tasks/06-26-brainstorm-agent-interaction-region-and-self-built-harness`
// for the PRD and research notes.

pub mod commands;
pub mod openai;
pub mod provider;
pub mod service;
pub mod types;

#[cfg(test)]
mod provider_tests;
#[cfg(test)]
mod service_tests;
