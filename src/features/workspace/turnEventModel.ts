import type { SessionTurn, TurnEvent, TurnEventKind, TurnTranscriptEntry } from "../../types/contracts";

export interface TurnEventGroup {
  id: TurnEventKind;
  title: string;
  events: TurnEvent[];
  defaultOpen: boolean;
}

const groupOrder: TurnEventKind[] = [
  "userInput",
  "contextInjection",
  "systemPrompt",
  "developerPrompt",
  "agentMessage",
  "toolCall",
  "toolResult",
  "reasoningSummary",
  "rawTranscript",
];

const groupTitles: Record<TurnEventKind, string> = {
  userInput: "User Input",
  contextInjection: "Injected Context",
  systemPrompt: "System Prompt",
  developerPrompt: "Developer Prompt",
  agentMessage: "Agent Response",
  toolCall: "Tool Calls",
  toolResult: "Tool Results",
  reasoningSummary: "Reasoning Summary",
  rawTranscript: "Raw Transcript",
};

const defaultOpen: Partial<Record<TurnEventKind, boolean>> = {
  userInput: true,
  agentMessage: true,
  toolCall: true,
  toolResult: true,
};

export function buildTurnEventGroups(turn: SessionTurn | null): TurnEventGroup[] {
  const events = eventsForTurn(turn);
  return groupOrder
    .map((kind) => ({
      id: kind,
      title: groupTitles[kind],
      events: events.filter((event) => event.kind === kind),
      defaultOpen: defaultOpen[kind] ?? false,
    }))
    .filter((group) => group.events.length > 0);
}

export function eventsForTurn(turn: SessionTurn | null): TurnEvent[] {
  if (!turn) return [];
  if (turn.events.length) return turn.events;
  return turn.transcript.map(transcriptToEvent);
}

function transcriptToEvent(entry: TurnTranscriptEntry): TurnEvent {
  const kind = entry.role === "user" ? "userInput" : entry.role === "assistant" ? "agentMessage" : "rawTranscript";
  return {
    kind,
    source: "legacyTranscript",
    title: groupTitles[kind],
    summary: entry.summary,
    excerpt: entry.excerpt,
    redacted: entry.redacted,
    timestamp: entry.timestamp,
  };
}
