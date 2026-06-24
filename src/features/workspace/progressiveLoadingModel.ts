import type { AppError, AsyncStatus, ReviewSessionInsightScope, SessionTurn, TurnDiffSnapshot } from "../../types/contracts";

export type ProgressiveLoadKind = "idle" | "loading" | "backgroundLoading" | "success" | "error" | "skipped";

export interface ProgressiveLoadState {
  error?: AppError | null;
  kind: ProgressiveLoadKind;
  retryable: boolean;
  source: "none" | "foreground" | "background" | "cache" | "snapshot";
}

export interface ProgressiveLoadInput<TPayload> {
  background?: boolean;
  error?: AppError | null;
  payload?: TPayload | null;
  snapshot?: TurnDiffSnapshot | null;
  status?: AsyncStatus;
}

export interface PreloadContextInput {
  reviewSessionId: string;
  selectedFilePath?: string | null;
  selectedTurnId?: string;
}

export interface PreloadFileCandidate {
  additions: number;
  deletions: number;
  group?: string;
  isBinary: boolean;
  path: string;
  role?: string;
  status: string;
}

const maxBackgroundPreloadDelta = 400;
const generatedPathPattern = /(^|[\\/])(dist|build|coverage|node_modules|target|\.next|\.nuxt)([\\/]|$)/;
const lowValuePathPattern = /(^|[\\/])(logs?|tmp|temp|debug)([\\/]|$)|\.(log|tmp|cache)$/i;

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

export function canRequestProgressiveResource(status?: AsyncStatus, hasPayload = status === "success") {
  return status !== "loading" && (status !== "success" || !hasPayload);
}

export function mergeTurnDetail<TTurn extends { id: string }>(turns: TTurn[], turnDetail: TTurn) {
  return turns.map((turn) => turn.id === turnDetail.id ? turnDetail : turn);
}

export function preloadContextKey(input: PreloadContextInput) {
  return [
    input.reviewSessionId,
    input.selectedTurnId ?? "all",
    input.selectedFilePath ?? "none",
  ].join(":");
}

export function isStalePreloadGeneration(jobGeneration: number, currentGeneration: number) {
  return jobGeneration !== currentGeneration;
}

export function preloadEligibleFiles(files: PreloadFileCandidate[], selectedFilePath?: string | null, limit = 3) {
  return files
    .filter((file) => isPreloadEligibleFile(file, selectedFilePath))
    .sort((left, right) => preloadFileScore(left) - preloadFileScore(right))
    .slice(0, limit)
    .map((file) => file.path);
}

export function isPreloadEligibleFile(file: PreloadFileCandidate, selectedFilePath?: string | null) {
  if (file.path === selectedFilePath) return false;
  if (file.isBinary) return false;
  if (file.status === "untracked") return false;
  if (file.group === "debug" || file.group === "temp") return false;
  if (file.role === "generated") return false;
  if (file.additions + file.deletions > maxBackgroundPreloadDelta) return false;
  return !generatedPathPattern.test(file.path) && !lowValuePathPattern.test(file.path);
}

function preloadFileScore(file: PreloadFileCandidate) {
  const groupScore = file.group === "task" ? 0 : file.group === "related" ? 20 : 40;
  const roleScore = file.role === "core_change" ? 0 : file.role === "test" ? 5 : 10;
  const statusScore = file.status === "modified" ? 0 : file.status === "renamed" ? 5 : 10;
  return groupScore + roleScore + statusScore + file.additions + file.deletions;
}

export function pruneRecordByLimit<TValue>(record: Record<string, TValue>, maxEntries: number, protectedKeys: string[] = []) {
  const entries = Object.entries(record);
  if (entries.length <= maxEntries) return record;
  const protectedSet = new Set(protectedKeys);
  const protectedEntries = entries.filter(([key]) => protectedSet.has(key));
  const regularEntries = entries.filter(([key]) => !protectedSet.has(key));
  return Object.fromEntries([
    ...regularEntries.slice(Math.max(0, regularEntries.length - Math.max(0, maxEntries - protectedEntries.length))),
    ...protectedEntries,
  ]);
}

export function progressiveLoadState<TPayload>(input: ProgressiveLoadInput<TPayload>): ProgressiveLoadState {
  if (input.payload) {
    return { kind: "success", retryable: false, source: "cache" };
  }

  if (input.status === "loading") {
    return {
      kind: input.background ? "backgroundLoading" : "loading",
      retryable: false,
      source: input.background ? "background" : "foreground",
    };
  }

  if (input.status === "error" || input.error) {
    return {
      error: input.error,
      kind: "error",
      retryable: input.error?.recoverable ?? true,
      source: input.background ? "background" : "foreground",
    };
  }

  if (isSkippedSnapshot(input.snapshot)) {
    return { kind: "skipped", retryable: true, source: "snapshot" };
  }

  return { kind: "idle", retryable: false, source: "none" };
}

export function isSkippedSnapshot(snapshot?: TurnDiffSnapshot | null) {
  return snapshot?.source === "skippedTooManyFiles";
}

export function diffSnapshotForPath(turn: SessionTurn | null | undefined, path?: string) {
  if (!path) return undefined;
  return turn?.changedFiles.find((file) => file.path === path)?.diffSnapshot;
}
