// Typed Tauri wrappers for the agent chat harness.
//
// Mirrors `src-tauri/src/chat/commands.rs`:
//   start_chat(req: ChatRequest, on_event: Channel<ChatStreamEvent>) -> generation_id
//   cancel_chat(generation_id: String) -> ()
//   list_chat_sessions() -> ChatSessionRow[]
//   get_chat_session(session_id: String) -> ChatMessageRow[]
//
// Tauri 2 bridges a frontend `Channel<T>` instance to a Rust `Channel<T>`
// command parameter: we construct a `Channel`, set `onmessage`, and pass it in
// the invoke args under the same key the Rust side names (`on_event`). The
// runtime registers the channel id and forwards every `sink.on_event.send()`
// to our handler.

import { Channel, invoke } from "@tauri-apps/api/core";
import type {
  ChatMessageRow,
  ChatRequest,
  ChatSessionRow,
  ChatStreamEvent,
} from "../../types/contracts";

type ChatEventHandler = (event: ChatStreamEvent) => void;

/**
 * Start a streaming chat. The backend pushes `ChatStreamEvent`s to the
 * channel until the stream completes, is cancelled, or errors. Resolves
 * with the generation id once the stream has finished (the backend command
 * stays alive for the whole stream so the channel lifetime binds to it).
 */
export async function startChat(req: ChatRequest, onEvent: ChatEventHandler): Promise<string> {
  const channel = new Channel<ChatStreamEvent>();
  channel.onmessage = onEvent;
  return invoke<string>("start_chat", { req, onEvent: channel });
}

/**
 * Cancel an in-flight chat by generation id. No-op if the id is unknown
 * (e.g. the stream already finished).
 */
export function cancelChat(generationId: string): Promise<void> {
  return invoke<void>("cancel_chat", { generationId });
}

/**
 * List all persisted chat sessions, newest first (by `updatedAt` desc).
 * Mirrors `chat::commands::list_chat_sessions`.
 */
export function listChatSessions(): Promise<ChatSessionRow[]> {
  return invoke<ChatSessionRow[]>("list_chat_sessions");
}

/**
 * Get one session's ordered messages. Returns an empty array for an
 * unknown session id so the UI can render an empty history without
 * special-casing missing rows. Mirrors `chat::commands::get_chat_session`.
 */
export function getChatSession(sessionId: string): Promise<ChatMessageRow[]> {
  return invoke<ChatMessageRow[]>("get_chat_session", { sessionId });
}
