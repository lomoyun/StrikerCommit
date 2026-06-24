import type { SessionTurn } from "../../types/contracts";
import type { ReviewSession } from "../../types/reviewSession";
import type { FactChainTarget } from "./factChainModel";

export interface CuratedTurnRef {
  annotation?: string;
  included: boolean;
  order: number;
  originalIndex: number;
  sourceSessionId: string;
  sourceSessionTitle?: string;
  target: FactChainTarget;
  turnId: string;
}

export interface CuratedReviewView {
  baseSessionId: string;
  createdAt: string;
  id: string;
  title: string;
  turnRefs: CuratedTurnRef[];
  updatedAt: string;
}

export interface CuratedReviewSummary {
  edited: boolean;
  hiddenCount: number;
  includedCount: number;
  sessionCount: number;
  totalCount: number;
}

export function createCuratedReviewView(session: ReviewSession, now = timestamp()): CuratedReviewView {
  return {
    baseSessionId: session.id,
    createdAt: now,
    id: `curated:${session.id}`,
    title: `${session.agentSession.title} curated review`,
    turnRefs: session.turns.map((turn, index) => curatedRefForTurn(session, turn, index)),
    updatedAt: now,
  };
}

export function ensureCuratedReviewView(session: ReviewSession, view?: CuratedReviewView | null, now = timestamp()): CuratedReviewView {
  if (!view || view.baseSessionId !== session.id) {
    return createCuratedReviewView(session, now);
  }
  const existing = new Map(view.turnRefs.map((ref) => [ref.turnId, ref]));
  const currentTurnIds = new Set(session.turns.map((turn) => turn.id));
  let nextOrder = Math.max(-1, ...view.turnRefs.map((ref) => ref.order)) + 1;
  const refs = session.turns.map((turn) => {
    const ref = existing.get(turn.id);
    if (ref) return ref;
    const nextRef = curatedRefForTurn(session, turn, nextOrder);
    nextOrder += 1;
    return nextRef;
  });
  const externalRefs = view.turnRefs.filter((ref) => !currentTurnIds.has(ref.turnId));
  return { ...view, turnRefs: [...refs, ...externalRefs], updatedAt: view.updatedAt };
}

export function curatedReviewSummary(view: CuratedReviewView): CuratedReviewSummary {
  const sessionIds = new Set(view.turnRefs.map((ref) => ref.sourceSessionId));
  const hiddenCount = view.turnRefs.filter((ref) => !ref.included).length;
  const orderChanged = view.turnRefs.some((ref, index) => ref.order !== index);
  const annotated = view.turnRefs.some((ref) => Boolean(ref.annotation?.trim()));
  return {
    edited: hiddenCount > 0 || orderChanged || annotated || sessionIds.size > 1,
    hiddenCount,
    includedCount: view.turnRefs.length - hiddenCount,
    sessionCount: sessionIds.size,
    totalCount: view.turnRefs.length,
  };
}

export function curatedDisclosure(view: CuratedReviewView) {
  const summary = curatedReviewSummary(view);
  return `Curated view · ${summary.includedCount} of ${summary.totalCount} turns · ${summary.sessionCount} sessions`;
}

export function curatedDownstreamDisclosure(view: CuratedReviewView) {
  const summary = curatedReviewSummary(view);
  return `based on a curated view (${summary.includedCount}/${summary.totalCount} turns)`;
}

export function visibleCuratedTurns(turns: SessionTurn[], view: CuratedReviewView, showRawSession: boolean): SessionTurn[] {
  if (showRawSession) return turns;
  const turnById = new Map(turns.map((turn) => [turn.id, turn]));
  return view.turnRefs
    .filter((ref) => ref.included)
    .slice()
    .sort((first, second) => first.order - second.order)
    .map((ref) => turnById.get(ref.turnId))
    .filter((turn): turn is SessionTurn => Boolean(turn));
}

export function toggleCuratedTurn(view: CuratedReviewView, turnId: string, now = timestamp()): CuratedReviewView {
  return {
    ...view,
    turnRefs: view.turnRefs.map((ref) => (ref.turnId === turnId ? { ...ref, included: !ref.included } : ref)),
    updatedAt: now,
  };
}

export function moveCuratedTurn(view: CuratedReviewView, turnId: string, direction: -1 | 1, now = timestamp()): CuratedReviewView {
  const ordered = view.turnRefs.slice().sort((first, second) => first.order - second.order);
  const index = ordered.findIndex((ref) => ref.turnId === turnId);
  const nextIndex = index + direction;
  if (index < 0 || nextIndex < 0 || nextIndex >= ordered.length) return view;
  const [ref] = ordered.splice(index, 1);
  ordered.splice(nextIndex, 0, ref);
  return {
    ...view,
    turnRefs: ordered.map((item, order) => ({ ...item, order })),
    updatedAt: now,
  };
}

export function annotateCuratedTurn(view: CuratedReviewView, turnId: string, annotation: string, now = timestamp()): CuratedReviewView {
  return {
    ...view,
    turnRefs: view.turnRefs.map((ref) => (ref.turnId === turnId ? { ...ref, annotation } : ref)),
    updatedAt: now,
  };
}

export function curatedRefByTurnId(view: CuratedReviewView) {
  return new Map(view.turnRefs.map((ref) => [ref.turnId, ref]));
}

function curatedRefForTurn(session: ReviewSession, turn: SessionTurn, order: number): CuratedTurnRef {
  return {
    included: true,
    order,
    originalIndex: turn.index,
    sourceSessionId: session.id,
    sourceSessionTitle: session.agentSession.title,
    target: { sessionId: session.id, turnId: turn.id, view: "session" },
    turnId: turn.id,
  };
}

function timestamp() {
  return String(Math.floor(Date.now() / 1000));
}
