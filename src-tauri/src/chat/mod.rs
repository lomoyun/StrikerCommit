// Provider-neutral Agent Runtime for streaming chat and scoped read-only tools.
//
// The module owns normalized model events, OpenAI-compatible protocol
// compilation, serial tool-loop orchestration, cancellation, and compatibility
// event projection. It coexists with the synchronous summary/commit providers.
// for the PRD and research notes.

mod adw_tool_handlers;
pub mod adw_tools;
pub mod commands;
pub mod loop_events;
pub mod loop_service;
pub mod loop_types;
pub mod model;
pub mod model_event;
pub mod openai;
mod openai_model;
mod openai_request;
pub mod provider;
pub mod service;
pub mod tool_loop;
pub mod tools;
pub mod types;

#[cfg(test)]
mod adw_tool_tests;
#[cfg(test)]
mod loop_test_support;
#[cfg(test)]
mod loop_tests;
#[cfg(test)]
mod model_tests;
#[cfg(test)]
mod openai_tool_tests;
#[cfg(test)]
mod provider_tests;
#[cfg(test)]
mod runtime_tests;
#[cfg(test)]
mod service_model_tests;
#[cfg(test)]
mod service_tests;
