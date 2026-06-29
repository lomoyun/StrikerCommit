# Chat Harness Guidelines

The agent interaction region runs an in-process LLM harness in `src-tauri/src/chat/`. It is a self-built harness (no LangChain-class framework): a streaming protocol layer, conversation state, and cancellation glue.

## Ownership

Module layout under `src-tauri/src/chat/`:

- `mod.rs` — module entry.
- `types.rs` — IPC contract types (`ChatStreamEvent`, `Message`, `ChatRequest`, `LlmError`). These cross the Tauri boundary and must stay in sync with `.trellis/spec/shared/contracts.md` and the TypeScript mirror added in PR2.
- `provider.rs` — the async `LlmStreamer` trait, the `MockStreamer`, and `select_streamer()`.
- `service.rs` — `Conversation` state, generation-id allocation, `run_chat` (stream → channel forwarding + accumulation + cancellation), and PR3 persistence glue (`ChatContext`, `persist_turn`, `resume_session`, `derive_title`).
- `commands.rs` — the `start_chat` / `cancel_chat` Tauri commands, the cancellation registry, and the PR3 `list_chat_sessions` / `get_chat_session` history commands.

Persistence (PR3) lives in `src-tauri/src/storage/chat_store.rs`, following the `task_store` pattern: free functions taking a `database_path: &Path`, parameterized SQL only, and `AppError` for failures. Tables `chat_sessions` / `chat_messages` are created by migration version 6 in `migrations.rs`.

## Coexistence With Existing Providers

The async `LlmStreamer` trait is **additive**. It does not replace the synchronous `SummaryProvider` / `CommitProvider` traits in `summary::provider` / `commit::provider`. Those remain one-shot, with their `rules` fallback. The chat harness is a separate streaming surface for the agent interaction region.

Future agent tool loops that need summary/commit capabilities will call `summary::service::generate_summary` / `commit::service::generate_commit_suggestion` from a tool layer; they will not modify the existing provider traits.

## Local-First And Degradation

- No `ADW_LLM_API_KEY` -> `MockStreamer` is selected automatically. The harness works with no network and no credentials.
- Provider failures (PR4) arrive as `ChatStreamEvent::Error` with `recoverable: true`, mirroring `AppError`. The frontend can retry or continue.
- The command `Result<T, AppError>` only signals whether the streaming session was established; mid-stream errors ride the channel because the command `Result` is already consumed by the streaming lifetime.

## Cancellation

- `start_chat` allocates a `generation_id` (monotonic `AtomicU64`, no `Date::now()`, no `uuid`) and inserts a `CancellationToken` into a `std::sync::Mutex<HashMap<String, CancellationToken>>` managed by Tauri.
- `cancel_chat(generation_id)` looks up the token and calls `.cancel()`.
- The streamer watches the token with `tokio::select!` and emits `ChatStreamEvent::Canceled`.
- `start_chat` removes its registry entry on return (success, cancel, or error) to avoid leaks.

## Async Runtime

- Tauri 2 ships a tokio runtime; chat commands are `async fn` and run on it. Do not introduce a separate `#[tokio::main]`.
- `start_chat` stays alive for the whole stream so the `Channel` lifetime binds to the command (simplest model). Do not spawn an unbounded background task and return immediately — the channel may drop.
- `Channel::send` is synchronous and non-blocking; call it directly in the async loop. Frontend batching (e.g. `requestAnimationFrame`) is a frontend concern, not a backend one.

## Out Of Scope For MVP (PR1)

- Real LLM calls (PR4 wires `async-openai`).
- Frontend chat UI (PR2).
- ~~SQLite conversation persistence (PR3).~~ Done in PR3.
- Tool-call loops / agent operations on ADW capabilities.
- Claude native API (the harness picks OpenAI-compatible endpoints via `async-openai`).

## Persistence (PR3)

- `start_chat` creates a `chat_sessions` row up front (title = first user turn truncated to 60 chars on a char boundary) and persists the finished turn (user prompt + assistant reply) when the stream finishes with a non-empty assistant reply (`Done` with text, or `Canceled` with a partial). `Error` outcomes and empty-stream cancels leave the assistant text empty, so the turn is skipped — no dangling half-row. The user prompt and assistant reply always land as a pair.
- `run_chat` stays persistence-free; the command layer calls `service::persist_turn` after the stream returns. This keeps the streaming loop's positional-parameter count under the limit and avoids DB I/O on the hot path.
- The `session_id` is allocated internally and not yet returned to the frontend (PR2 keeps returning `generation_id` for cancellation). `list_chat_sessions` / `get_chat_session` expose history so a future frontend can resume.
- `persist_turn` derives the next `sequence` from the current row count so a turn's user + assistant rows share a monotonic counter without caller-side state.
- Best-effort: if the database is unavailable, `start_chat` still runs the stream (local-first chat works) and simply skips persistence.

## Testing

PR1 covers:
- Mock streamer yields the expected delta sequence then `Done`.
- Cancellation stops the stream before `Done` and emits `Canceled`.
- `run_chat` forwards every event to the `Channel` and accumulates the full text.
- Provider errors map to recoverable `Error` events.

PR3 adds:
- Migration version 6 is idempotent and records the `chat_sessions` / `chat_messages` tables.
- `create_session` / `list_sessions` / `append_message` / `list_messages` round-trip; unknown session ids are rejected (append) or yield empty (list messages).
- `persist_turn` + `resume_session` replay a turn in order; sequences are monotonic across turns; `derive_title` truncates on a char boundary (including multi-byte UTF-8).

Future PRs add real-provider failure-boundary tests.
