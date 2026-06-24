import type { SessionTurn, TurnEvent, TurnEventKind } from "../../types/contracts";
import type { ReviewFile, ReviewSession } from "../../types/reviewSession";
import type { FactChainTarget } from "./factChainModel";
import { v2CopyEn } from "../../lib/i18n/v2CopyEn";

export type ContextPackItemKind = "turnSummary" | "userInput" | "contextInjection" | "reasoningSummary" | "promptTrace" | "fileDiff" | "humanNote";
export type ContextItemQuality = "verified" | "unverified" | "fromReverted";
export type ContextItemStaleness = "fresh" | "stale" | "unknown";
export type ContextItemFeedback = "useful" | "misleading" | "unused";

export interface ContextPackSource {
  eventKind?: TurnEventKind;
  filePath?: string;
  label: string;
  sessionId?: string;
  target?: FactChainTarget;
  turnId?: string;
}

export interface ContextPackItem {
  body: string;
  createdAt: string;
  feedback?: ContextItemFeedback;
  filePaths: string[];
  humanNote?: string;
  id: string;
  kind: ContextPackItemKind;
  quality: ContextItemQuality;
  source: ContextPackSource;
  staleness: ContextItemStaleness;
  title: string;
}

export interface ContextPack {
  createdAt: string;
  id: string;
  items: ContextPackItem[];
  title: string;
  updatedAt: string;
}

export interface ContextPackSummary {
  itemCount: number;
  revertedCount: number;
  sessionCount: number;
  staleCount: number;
  verifiedCount: number;
}

export function createContextPack(title = v2CopyEn.models.contextPack.defaultTitle, now = timestamp()): ContextPack {
  return {
    createdAt: now,
    id: `context-pack:${now}`,
    items: [],
    title,
    updatedAt: now,
  };
}

export function contextItemFromTurn(session: ReviewSession, turn: SessionTurn, now = timestamp()): ContextPackItem {
  const filePaths = turn.changedFiles.map((file) => file.path);
  return {
    body: turn.assistantMessageSummary || turn.userMessageSummary || `Turn ${turn.index}`,
    createdAt: now,
    filePaths,
    id: contextItemId("turnSummary", session.id, turn.id),
    kind: "turnSummary",
    quality: qualityForTurn(turn),
    source: turnSource(session.id, turn),
    staleness: stalenessForFiles(filePaths, []),
    title: `Turn ${String(turn.index).padStart(2, "0")} summary`,
  };
}

export function contextItemFromTurnEvent(session: ReviewSession, turn: SessionTurn, event: TurnEvent, index: number, now = timestamp()): ContextPackItem {
  const kind = eventKindToContextKind(event.kind);
  return {
    body: event.excerpt || event.summary,
    createdAt: now,
    filePaths: turn.changedFiles.map((file) => file.path),
    id: contextItemId(kind, session.id, turn.id, String(index)),
    kind,
    quality: qualityForTurn(turn),
    source: {
      ...turnSource(session.id, turn),
      eventKind: event.kind,
      label: `${turnSource(session.id, turn).label} · ${event.title}`,
    },
    staleness: stalenessForFiles(turn.changedFiles.map((file) => file.path), []),
    title: event.title,
  };
}

export function contextItemFromFile(session: ReviewSession, file: ReviewFile, turn?: SessionTurn | null, now = timestamp()): ContextPackItem {
  return {
    body: `${file.path}\n${file.status} · +${file.additions} -${file.deletions}`,
    createdAt: now,
    filePaths: [file.path],
    id: contextItemId("fileDiff", session.id, turn?.id ?? "session", file.path),
    kind: "fileDiff",
    quality: turn ? qualityForTurn(turn) : "unverified",
    source: {
      filePath: file.path,
      label: turn ? `${session.id} · Turn ${turn.index} · ${file.path}` : `${session.id} · ${file.path}`,
      sessionId: session.id,
      target: { filePath: file.path, sessionId: session.id, turnId: turn?.id, view: "session" },
      turnId: turn?.id,
    },
    staleness: stalenessForFiles([file.path], []),
    title: file.path,
  };
}

export function contextItemFromHumanNote(note: string, now = timestamp()): ContextPackItem {
  const body = note.trim();
  return {
    body,
    createdAt: now,
    filePaths: [],
    id: contextItemId("humanNote", "human", now),
    kind: "humanNote",
    quality: "unverified",
    source: { label: v2CopyEn.models.contextPack.humanNoteLabel },
    staleness: "unknown",
    humanNote: body,
    title: v2CopyEn.models.contextPack.humanNoteLabel,
  };
}

export function addContextPackItem(pack: ContextPack, item: ContextPackItem, now = timestamp()): ContextPack {
  if (!item.body.trim()) return pack;
  if (pack.items.some((current) => current.id === item.id)) return pack;
  return { ...pack, items: [...pack.items, item], updatedAt: now };
}

export function removeContextPackItem(pack: ContextPack, itemId: string, now = timestamp()): ContextPack {
  return { ...pack, items: pack.items.filter((item) => item.id !== itemId), updatedAt: now };
}

export function moveContextPackItem(pack: ContextPack, itemId: string, direction: -1 | 1, now = timestamp()): ContextPack {
  const index = pack.items.findIndex((item) => item.id === itemId);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= pack.items.length) return pack;
  const items = pack.items.slice();
  const [item] = items.splice(index, 1);
  items.splice(nextIndex, 0, item);
  return { ...pack, items, updatedAt: now };
}

export function recordContextItemFeedback(pack: ContextPack, itemId: string, feedback: ContextItemFeedback, now = timestamp()): ContextPack {
  return {
    ...pack,
    items: pack.items.map((item) => (item.id === itemId ? { ...item, feedback } : item)),
    updatedAt: now,
  };
}

export function contextPackSummary(pack: ContextPack): ContextPackSummary {
  const sessionIds = new Set(pack.items.map((item) => item.source.sessionId).filter(Boolean));
  return {
    itemCount: pack.items.length,
    revertedCount: pack.items.filter((item) => item.quality === "fromReverted").length,
    sessionCount: sessionIds.size,
    staleCount: pack.items.filter((item) => item.staleness === "stale").length,
    verifiedCount: pack.items.filter((item) => item.quality === "verified").length,
  };
}

export function stalenessForFiles(filePaths: string[], changedSinceCapture: string[]): ContextItemStaleness {
  if (!filePaths.length) return "unknown";
  const changed = new Set(changedSinceCapture);
  return filePaths.some((path) => changed.has(path)) ? "stale" : "fresh";
}

export function serializeContextPackAsContext(pack: ContextPack): string {
  const summary = contextPackSummary(pack);
  return [
    `# ${pack.title}`,
    `${summary.itemCount} items · ${summary.sessionCount} sessions · ${summary.revertedCount} reverted · ${summary.staleCount} stale`,
    "",
    ...pack.items.map((item, index) => [
      `## ${index + 1}. ${item.title}`,
      `Source: ${item.source.label}`,
      `Quality: ${item.quality}`,
      `Staleness: ${item.staleness}`,
      item.humanNote ? `Note: ${item.humanNote}` : "",
      item.body,
    ].filter(Boolean).join("\n")),
  ].join("\n\n");
}

export function serializeContextPackAsAgentsSnippet(pack: ContextPack): string {
  return [
    "## Reusable Context From StrikerCommit",
    "",
    serializeContextPackAsContext(pack),
    "",
    "Use this as evidence-backed context. Treat stale or unverified items as hints, not facts.",
  ].join("\n");
}

export function seedPromptFromContextPack(pack: ContextPack): string {
  return [
    "Seed a new coding session with this Context Pack.",
    "",
    serializeContextPackAsContext(pack),
  ].join("\n");
}

function turnSource(sessionId: string, turn: SessionTurn): ContextPackSource {
  return {
    label: `${sessionId} · Turn ${turn.index}`,
    sessionId,
    target: { sessionId, turnId: turn.id, view: "session" },
    turnId: turn.id,
  };
}

function qualityForTurn(turn: SessionTurn): ContextItemQuality {
  if (turn.status === "failed") return "fromReverted";
  if (turn.status === "completed" || turn.status === "tested") return "verified";
  return "unverified";
}

function eventKindToContextKind(kind: TurnEventKind): ContextPackItemKind {
  if (kind === "contextInjection") return "contextInjection";
  if (kind === "reasoningSummary") return "reasoningSummary";
  if (kind === "userInput") return "userInput";
  return "promptTrace";
}

function contextItemId(kind: ContextPackItemKind, ...parts: string[]) {
  return `context:${kind}:${parts.map((part) => part.replace(/\s+/g, "-")).join(":")}`;
}

function timestamp() {
  return String(Math.floor(Date.now() / 1000));
}
