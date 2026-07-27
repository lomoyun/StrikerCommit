// useChat — streaming chat state for the Agent view.
//
// State machine:
//   idle      no active stream; messages holds the completed conversation
//   streaming a stream is open; streamingText accumulates delta text
//   error     the stream failed; error holds the message; messages unchanged
//
// send(text):
//   1. push the user message into `messages`
//   2. status = "streaming", clear streamingText/error
//   3. call startChat({messages}, onEvent); store the returned generation id
//   4. onEvent:
//        delta  -> streamingText += text
//        usage  -> ignored (no token UI in MVP)
//        done   -> push assistant(fullText ?? streamingText), clear streamingText, idle
//        error  -> status = "error", keep streamingText in messages as a partial assistant turn? No — per prd, set error and drop partial.
//        canceled -> push assistant(streamingText) as partial, clear streamingText, idle
//   5. store generationId for stop()
//
// stop(): calls cancelChat(generationId). The backend (or mock) then emits
// a `canceled` event which drives the state transition above.
//
// PR1.5: the live backend `start_chat` now spawns the stream into a
// background task and resolves with the generation id immediately, so
// `generationIdRef` is populated before tokens finish streaming —
// stop() works mid-stream on the real backend. Browser preview
// degradation also assigns a synthetic id right away, so stop() works
// there too.
//
// Browser preview degradation: when startChat throws "Tauri runtime is
// unavailable in browser preview" (no __TAURI_INTERNALS__), we fall back to a
// local mock streamer that yields a fixed delta sequence then done — matching
// the backend MockStreamer output so the demo experience is consistent.

import { useCallback, useEffect, useRef, useState } from "react";
import { cancelChat, startChat } from "../../lib/tauri/chat";
import type { AgentContext, ChatMessage, ChatRequest, ChatStreamEvent } from "../../types/contracts";

export type ChatStatus = "idle" | "streaming" | "error";

export interface UseChatResult {
  messages: ChatMessage[];
  streamingText: string;
  status: ChatStatus;
  error: string | null;
  send: (text: string) => void;
  stop: () => void;
}

const TAURI_UNAVAILABLE = "Tauri runtime is unavailable in browser preview";

const MOCK_DELTAS = ["Hello", " from ", "ADW agent."] as const;
const MOCK_STEP_MS = 120;

export function useChat(agentContext?: AgentContext): UseChatResult {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamingText, setStreamingText] = useState("");
  const [status, setStatus] = useState<ChatStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  // Mirror of `streamingText` so terminal events (done/canceled) can read the
  // accumulated text without nesting a setState call inside another setState
  // updater (React forbids side effects in updater functions). The ref is
  // updated in the same tick as `setStreamingText` via `applyStreamingText`.
  const streamingTextRef = useRef("");
  const generationIdRef = useRef<string | null>(null);
  const mockTimersRef = useRef<number[]>([]);

  const appendMessage = useCallback((message: ChatMessage) => {
    setMessages((current) => [...current, message]);
  }, []);

  // Single setter that keeps the ref and state in sync. Every streaming-text
  // mutation goes through here so `streamingTextRef.current` stays accurate.
  const applyStreamingText = useCallback((next: string) => {
    streamingTextRef.current = next;
    setStreamingText(next);
  }, []);

  const handleEvent = useCallback((event: ChatStreamEvent) => {
    switch (event.kind) {
      case "delta":
        applyStreamingText(streamingTextRef.current + event.text);
        return;
      case "done": {
        const text = event.fullText || streamingTextRef.current;
        if (text) appendMessage({ role: "assistant", content: text });
        applyStreamingText("");
        setStatus("idle");
        generationIdRef.current = null;
        return;
      }
      case "error":
        setError(event.message);
        setStatus("error");
        applyStreamingText("");
        generationIdRef.current = null;
        return;
      case "canceled": {
        const partial = streamingTextRef.current;
        if (partial) appendMessage({ role: "assistant", content: partial });
        applyStreamingText("");
        setStatus("idle");
        generationIdRef.current = null;
        return;
      }
      case "usage":
        return;
    }
  }, [appendMessage, applyStreamingText]);

  const runMockStream = useCallback(() => {
    mockTimersRef.current = [];
    const full: string[] = [];
    MOCK_DELTAS.forEach((delta, index) => {
      const timer = window.setTimeout(() => {
        full.push(delta);
        handleEvent({ kind: "delta", text: delta });
        if (index === MOCK_DELTAS.length - 1) {
          const doneTimer = window.setTimeout(() => {
            handleEvent({ kind: "done", fullText: full.join("") });
          }, MOCK_STEP_MS);
          mockTimersRef.current.push(doneTimer);
        }
      }, (index + 1) * MOCK_STEP_MS);
      mockTimersRef.current.push(timer);
    });
    generationIdRef.current = "mock";
  }, [handleEvent]);

  const clearMockTimers = useCallback(() => {
    mockTimersRef.current.forEach((timer) => window.clearTimeout(timer));
    mockTimersRef.current = [];
  }, []);

  // Clear any pending mock timers on unmount so browser-preview mock streams
  // do not fire state updates on an unmounted component.
  useEffect(() => clearMockTimers, [clearMockTimers]);

  const send = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed || status === "streaming") return;

    appendMessage({ role: "user", content: trimmed });
    setStatus("streaming");
    applyStreamingText("");
    setError(null);

    const req: ChatRequest = {
      messages: [...messages, { role: "user" as const, content: trimmed }],
      agentContext,
    };
    void startChat(req, handleEvent).then(
      (genId) => {
        generationIdRef.current = genId;
      },
      (cause: unknown) => {
        if (cause instanceof Error && cause.message === TAURI_UNAVAILABLE) {
          runMockStream();
          return;
        }
        setError(cause instanceof Error ? cause.message : String(cause));
        setStatus("error");
      },
    );
  }, [agentContext, appendMessage, applyStreamingText, handleEvent, messages, runMockStream, status]);

  const stop = useCallback(() => {
    const genId = generationIdRef.current;
    if (!genId) return;
    if (genId === "mock") {
      clearMockTimers();
      handleEvent({ kind: "canceled" });
      return;
    }
    void cancelChat(genId).catch(() => {
      // Backend may have already finished; treat as best-effort.
    });
  }, [clearMockTimers, handleEvent]);

  return { messages, streamingText, status, error, send, stop };
}
