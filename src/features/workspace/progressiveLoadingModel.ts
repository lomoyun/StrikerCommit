import type { ReviewSessionInsightScope, SessionTurn } from "../../types/contracts";

export function reviewSessionFileDiffKey(reviewSessionId: string, filePath: string, turnId?: string) {
  return [reviewSessionId, turnId ?? "session", filePath].join(":");
}

export function reviewSessionTurnKey(reviewSessionId: string, turnId: string) {
  return [reviewSessionId, turnId].join(":");
}

export function reviewSessionInsightScopeKey(scope: ReviewSessionInsightScope) {
  return [
    scope.kind,
    scope.sessionId ?? "working-tree",
    scope.turnId ?? "all-turns",
    scope.filePath ?? "all-files",
  ].join(":");
}

export function nextPreloadTurnId(turns: SessionTurn[], selectedTurnId: string) {
  const actionableTurns = turns.filter((turn) => turn.id !== "all");
  if (!actionableTurns.length) return undefined;
  if (selectedTurnId === "all") return actionableTurns[0]?.id;
  const index = actionableTurns.findIndex((turn) => turn.id === selectedTurnId);
  return index >= 0 ? actionableTurns[index + 1]?.id : actionableTurns[0]?.id;
}
