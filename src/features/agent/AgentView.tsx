// AgentView — the fourth workspace view (Agent interaction region).
//
// Presentational component that owns its own chat state via `useChat`. Renders
// the message stream (user right, assistant left), a live streaming indicator,
// an input box, and a stop button while a stream is open. Designed to occupy
// the workbench main area and stay visually consistent with the other three
// views (semantic tokens, border radius <= 8px, mono for code-ish text).

import { ArrowUp, Square } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AgentContext } from "../../types/contracts";
import { useChat } from "./useChat";

interface AgentViewProps {
  text: V2Copy;
  agentContext?: AgentContext;
}

export function AgentView({ text, agentContext }: AgentViewProps) {
  const agentText = text.agent;
  const chat = useChat(agentContext);
  const [draft, setDraft] = useState("");
  const scrollRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll to bottom when new content arrives.
  useEffect(() => {
    const node = scrollRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [chat.messages, chat.streamingText]);

  const isStreaming = chat.status === "streaming";
  const canSend = draft.trim().length > 0 && !isStreaming;

  function handleSubmit() {
    if (!canSend) return;
    chat.send(draft);
    setDraft("");
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      handleSubmit();
    }
  }

  return (
    <div className="grid h-full grid-rows-[auto_1fr_auto] bg-background">
      <header className="flex h-12 items-center border-b border-border px-4">
        <h2 className="text-sm font-semibold text-foreground">{agentText.title}</h2>
        {chat.status === "error" ? (
          <span className="ml-3 text-xs text-danger">{agentText.error}</span>
        ) : null}
      </header>

      <div
        className="workspace-scrollbar overflow-y-auto px-4 py-4"
        ref={scrollRef}
      >
        {chat.messages.length === 0 && !isStreaming ? (
          <div className="grid h-full place-items-center">
            <p className="text-sm text-muted-foreground">{agentText.empty}</p>
          </div>
        ) : (
          <ul className="mx-auto flex max-w-3xl flex-col gap-3">
            {chat.messages.map((message, index) => (
              <MessageBubble key={`${index}-${message.role}`} message={message} />
            ))}
            {isStreaming ? (
              <MessageBubble
                message={{ role: "assistant", content: chat.streamingText }}
                streaming
              />
            ) : null}
          </ul>
        )}
      </div>

      <footer className="border-t border-border px-4 py-3">
        <div className="mx-auto flex max-w-3xl items-end gap-2">
          <label className="flex-1">
            <textarea
              aria-label={agentText.placeholder}
              className="min-h-[44px] w-full resize-none rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:ring-2 focus:ring-accent disabled:opacity-50"
              disabled={isStreaming}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={agentText.placeholder}
              rows={1}
              value={draft}
            />
          </label>
          {isStreaming ? (
            <Button onClick={chat.stop} size="md" variant="outline">
              <Square className="h-3.5 w-3.5" />
              <span>{agentText.stop}</span>
            </Button>
          ) : (
            <Button disabled={!canSend} onClick={handleSubmit} size="md" variant="default">
              <ArrowUp className="h-3.5 w-3.5" />
              <span>{agentText.send}</span>
            </Button>
          )}
        </div>
      </footer>
    </div>
  );
}

interface MessageBubbleProps {
  message: { role: string; content: string };
  streaming?: boolean;
}

function MessageBubble({ message, streaming }: MessageBubbleProps) {
  const isUser = message.role === "user";
  const empty = !message.content;

  return (
    <li className={cn("flex", isUser ? "justify-end" : "justify-start")}>
      <div
        className={cn(
          "max-w-[85%] whitespace-pre-wrap break-words rounded-md px-3 py-2 text-sm",
          isUser
            ? "bg-selected text-foreground"
            : "bg-panel text-foreground border border-border",
          streaming && empty && "text-muted-foreground",
        )}
      >
        {streaming && empty ? "…" : message.content}
      </div>
    </li>
  );
}
