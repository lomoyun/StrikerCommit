import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { importLatestCodexSession } from "../../lib/tauri/codexSessions";
import {
  getReviewSessionShell,
  getReviewSessionFileDiff,
  getReviewSessionInsight,
  getReviewSessionTurnDetail,
  listReviewSessions,
  refreshReviewSession,
  startManualReviewSession,
} from "../../lib/tauri/sessions";
import type {
  AppError,
  AsyncStatus,
  ReviewSessionDetails,
  ReviewSessionFileDiff,
  ReviewSessionInsight,
  ReviewSessionInsightScope,
  ReviewSessionShell,
  ReviewSessionSummary,
  SessionTurn,
  SessionTurnShell,
} from "../../types/contracts";
import { canRequestProgressiveResource, isStalePreloadGeneration, mergeTurnDetail, preloadContextKey, preloadEligibleFiles, pruneRecordByLimit, reviewSessionFileDiffKey, reviewSessionInsightScopeKey, reviewSessionTurnKey, type PreloadFileCandidate } from "./progressiveLoadingModel";

const selectedSessionPreferenceKey = "adw.selectedReviewSessionId";
const preloadDisabledPreferenceKey = "adw.session.preloadDisabled";
const preloadDelayMs = 500;
const maxConcurrentPreloads = 2;
const maxCachedFileDiffs = 50;

export interface SessionPreloadRequest {
  activeFiles: PreloadFileCandidate[];
  nextTurnId?: string;
  reviewSessionId: string;
  selectedFilePath?: string | null;
  selectedTurnId?: string;
}

interface PreloadJob {
  generation: number;
  key: string;
  run: () => Promise<void>;
}

interface ReviewSessionsState {
  sessions: ReviewSessionSummary[];
  sessionShellById: Record<string, ReviewSessionShell>;
  selectedSession: ReviewSessionDetails | null;
  selectedSessionShell: ReviewSessionShell | null;
  selectedSessionId: string | null;
  listStatus: AsyncStatus;
  listError: AppError | null;
  shellStatusById: Record<string, AsyncStatus>;
  shellErrorById: Record<string, AppError | null>;
  detailStatus: AsyncStatus;
  detailError: AppError | null;
  turnStatusById: Record<string, AsyncStatus>;
  turnErrorById: Record<string, AppError | null>;
  fileDiffByKey: Record<string, ReviewSessionFileDiff>;
  fileDiffStatusByKey: Record<string, AsyncStatus>;
  fileDiffErrorByKey: Record<string, AppError | null>;
  insightByScopeKey: Record<string, ReviewSessionInsight>;
  insightStatusByScopeKey: Record<string, AsyncStatus>;
  insightErrorByScopeKey: Record<string, AppError | null>;
  refresh: (repositoryPath?: string) => Promise<void>;
  selectSession: (reviewSessionId: string) => void;
  ensureSelectedSessionLoaded: () => Promise<void>;
  ensureSelectedSessionShell: () => Promise<void>;
  startManual: (repositoryPath: string, title: string) => Promise<void>;
  importLatestCodex: (repositoryPath: string) => Promise<void>;
  captureCurrent: (reviewSessionId: string) => Promise<void>;
  load: (reviewSessionId: string) => Promise<void>;
  loadSessionShell: (reviewSessionId: string) => Promise<void>;
  loadTurn: (reviewSessionId: string, turnId: string) => Promise<void>;
  loadFileDiff: (reviewSessionId: string, filePath: string, turnId?: string) => Promise<void>;
  loadInsight: (scope: ReviewSessionInsightScope) => Promise<void>;
  preloadSessionResources: (request: SessionPreloadRequest) => void;
}

export function useReviewSessions(repositoryPath: string): ReviewSessionsState {
  const [sessions, setSessions] = useState<ReviewSessionSummary[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(() => readSelectedSessionPreference());
  const [sessionShellById, setSessionShellById] = useState<Record<string, ReviewSessionShell>>({});
  const [sessionDetailsById, setSessionDetailsById] = useState<Record<string, ReviewSessionDetails>>({});
  const [listStatus, setListStatus] = useState<AsyncStatus>("idle");
  const [listError, setListError] = useState<AppError | null>(null);
  const [shellStatusById, setShellStatusById] = useState<Record<string, AsyncStatus>>({});
  const [shellErrorById, setShellErrorById] = useState<Record<string, AppError | null>>({});
  const [turnStatusById, setTurnStatusById] = useState<Record<string, AsyncStatus>>({});
  const [turnErrorById, setTurnErrorById] = useState<Record<string, AppError | null>>({});
  const [fileDiffByKey, setFileDiffByKey] = useState<Record<string, ReviewSessionFileDiff>>({});
  const [fileDiffStatusByKey, setFileDiffStatusByKey] = useState<Record<string, AsyncStatus>>({});
  const [fileDiffErrorByKey, setFileDiffErrorByKey] = useState<Record<string, AppError | null>>({});
  const [insightByScopeKey, setInsightByScopeKey] = useState<Record<string, ReviewSessionInsight>>({});
  const [insightStatusByScopeKey, setInsightStatusByScopeKey] = useState<Record<string, AsyncStatus>>({});
  const [insightErrorByScopeKey, setInsightErrorByScopeKey] = useState<Record<string, AppError | null>>({});
  const listRequest = useRef(0);
  const shellRequests = useRef<Record<string, number>>({});
  const turnRequests = useRef<Record<string, number>>({});
  const fileDiffRequests = useRef<Record<string, number>>({});
  const insightRequests = useRef<Record<string, number>>({});
  const turnStatusRef = useRef<Record<string, AsyncStatus>>({});
  const fileDiffStatusRef = useRef<Record<string, AsyncStatus>>({});
  const insightStatusRef = useRef<Record<string, AsyncStatus>>({});
  const fileDiffCacheKeys = useRef<Set<string>>(new Set());
  const preloadQueue = useRef<PreloadJob[]>([]);
  const queuedPreloadKeys = useRef<Set<string>>(new Set());
  const activePreloadCount = useRef(0);
  const preloadTimer = useRef<number | null>(null);
  const preloadContext = useRef<string | null>(null);
  const preloadGeneration = useRef(0);

  const selectedSessionShell = selectedSessionId ? sessionShellById[selectedSessionId] ?? null : null;
  const selectedSession = useMemo(() => {
    if (!selectedSessionId) return null;
    return sessionDetailsById[selectedSessionId] ?? shellToDetails(sessionShellById[selectedSessionId]) ?? null;
  }, [selectedSessionId, sessionDetailsById, sessionShellById]);
  const detailStatus = selectedSessionId ? shellStatusById[selectedSessionId] ?? "idle" : "idle";
  const detailError = selectedSessionId ? shellErrorById[selectedSessionId] ?? null : null;

  const refresh = useCallback(async (pathOverride?: string) => {
    const path = pathOverride ?? repositoryPath;
    if (!path.trim()) {
      setListStatus("idle");
      return;
    }

    const requestId = ++listRequest.current;
    setListStatus("loading");
    setListError(null);
    try {
      const result = await listReviewSessions(path);
      if (requestId !== listRequest.current) return;
      setSessions(result);
      setSessionShellById((current) => filterSessionRecord(current, result));
      setSessionDetailsById((current) => filterSessionRecord(current, result));
      setSelectedSessionId((currentId) => {
        const persistedId = readSelectedSessionPreference();
        const nextId = pickSelectedSessionId(result, currentId ?? persistedId);
        if (nextId) {
          persistSelectedSession(nextId);
        } else {
          clearSelectedSessionPreference();
        }
        return nextId;
      });
      setListStatus("success");
    } catch (cause) {
      if (requestId !== listRequest.current) return;
      setListError(toAppError(cause));
      setListStatus("error");
    }
  }, [repositoryPath]);

  const selectSession = useCallback((reviewSessionId: string) => {
    setSelectedSessionId(reviewSessionId);
    persistSelectedSession(reviewSessionId);
  }, []);

  const loadSessionShell = useCallback(async (reviewSessionId: string) => {
    if (sessionShellById[reviewSessionId] || shellStatusById[reviewSessionId] === "loading") {
      return;
    }
    const requestId = nextRequestId(shellRequests.current, reviewSessionId);
    setShellStatusById((current) => ({ ...current, [reviewSessionId]: "loading" }));
    setShellErrorById((current) => ({ ...current, [reviewSessionId]: null }));
    try {
      const result = await getReviewSessionShell(reviewSessionId);
      if (!isLatestRequest(shellRequests.current, reviewSessionId, requestId)) return;
      setSessionShellById((current) => ({ ...current, [reviewSessionId]: result.shell }));
      setShellStatusById((current) => ({ ...current, [reviewSessionId]: "success" }));
    } catch (cause) {
      if (!isLatestRequest(shellRequests.current, reviewSessionId, requestId)) return;
      setShellErrorById((current) => ({ ...current, [reviewSessionId]: toAppError(cause) }));
      setShellStatusById((current) => ({ ...current, [reviewSessionId]: "error" }));
    }
  }, [sessionShellById, shellStatusById]);

  const loadShell = useCallback(async (reviewSessionId: string) => {
    selectSession(reviewSessionId);
    await loadSessionShell(reviewSessionId);
  }, [loadSessionShell, selectSession]);

  const ensureSelectedSessionShell = useCallback(async () => {
    if (!selectedSessionId || sessionShellById[selectedSessionId]) {
      return;
    }
    await loadSessionShell(selectedSessionId);
  }, [loadSessionShell, selectedSessionId, sessionShellById]);

  const load = loadShell;
  const ensureSelectedSessionLoaded = ensureSelectedSessionShell;

  const startManual = useCallback(async (path: string, title: string) => {
    try {
      const result = await startManualReviewSession({ repositoryPath: path, title });
      setSessionDetailsById((current) => ({ ...current, [result.detail.id]: result.detail }));
      setSessionShellById((current) => ({ ...current, [result.detail.id]: shellFromDetails(result.detail) }));
      setSelectedSessionId(result.detail.id);
      persistSelectedSession(result.detail.id);
      setShellStatusById((current) => ({ ...current, [result.detail.id]: "success" }));
      await refresh(path);
    } catch (cause) {
      const id = selectedSessionId ?? "pending";
      setShellErrorById((current) => ({ ...current, [id]: toAppError(cause) }));
      setShellStatusById((current) => ({ ...current, [id]: "error" }));
    }
  }, [refresh, selectedSessionId]);

  const importLatestCodex = useCallback(async (path: string) => {
    try {
      const result = await importLatestCodexSession(path);
      setSessionDetailsById((current) => ({ ...current, [result.detail.id]: result.detail }));
      setSessionShellById((current) => ({ ...current, [result.detail.id]: shellFromDetails(result.detail) }));
      setSelectedSessionId(result.detail.id);
      persistSelectedSession(result.detail.id);
      setShellStatusById((current) => ({ ...current, [result.detail.id]: "success" }));
      await refresh(result.detail.repositoryPath);
    } catch (cause) {
      const id = selectedSessionId ?? "pending";
      setShellErrorById((current) => ({ ...current, [id]: toAppError(cause) }));
      setShellStatusById((current) => ({ ...current, [id]: "error" }));
    }
  }, [refresh, selectedSessionId]);

  const captureCurrent = useCallback(async (reviewSessionId: string) => {
    setShellStatusById((current) => ({ ...current, [reviewSessionId]: "loading" }));
    setShellErrorById((current) => ({ ...current, [reviewSessionId]: null }));
    try {
      const result = await refreshReviewSession({ reviewSessionId });
      setSessionDetailsById((current) => ({ ...current, [result.detail.id]: result.detail }));
      setSessionShellById((current) => ({ ...current, [result.detail.id]: shellFromDetails(result.detail) }));
      setSelectedSessionId(result.detail.id);
      persistSelectedSession(result.detail.id);
      setShellStatusById((current) => ({ ...current, [result.detail.id]: "success" }));
      await refresh(result.detail.repositoryPath);
    } catch (cause) {
      setShellErrorById((current) => ({ ...current, [reviewSessionId]: toAppError(cause) }));
      setShellStatusById((current) => ({ ...current, [reviewSessionId]: "error" }));
    }
  }, [refresh]);

  const loadTurn = useCallback(async (reviewSessionId: string, turnId: string) => {
    if (!canRequestProgressiveResource(turnStatusRef.current[turnId])) {
      return;
    }
    const requestKey = reviewSessionTurnKey(reviewSessionId, turnId);
    const requestId = nextRequestId(turnRequests.current, requestKey);
    setTurnStatusById((current) => {
      const next = { ...current, [turnId]: "loading" as AsyncStatus };
      turnStatusRef.current = next;
      return next;
    });
    setTurnErrorById((current) => ({ ...current, [turnId]: null }));
    try {
      const result = await getReviewSessionTurnDetail(reviewSessionId, turnId);
      if (!isLatestRequest(turnRequests.current, requestKey, requestId)) return;
      setSessionDetailsById((current) => updateTurnDetail(current, sessionShellById, reviewSessionId, result.turn));
      setTurnStatusById((current) => {
        const next = { ...current, [turnId]: "success" as AsyncStatus };
        turnStatusRef.current = next;
        return next;
      });
    } catch (cause) {
      if (!isLatestRequest(turnRequests.current, requestKey, requestId)) return;
      setTurnErrorById((current) => ({ ...current, [turnId]: toAppError(cause) }));
      setTurnStatusById((current) => {
        const next = { ...current, [turnId]: "error" as AsyncStatus };
        turnStatusRef.current = next;
        return next;
      });
    }
  }, [sessionShellById]);

  const loadFileDiff = useCallback(async (reviewSessionId: string, filePath: string, turnId?: string) => {
    const key = reviewSessionFileDiffKey(reviewSessionId, filePath, turnId);
    if (!canRequestProgressiveResource(fileDiffStatusRef.current[key], Boolean(fileDiffByKey[key]))) {
      return;
    }
    const requestId = nextRequestId(fileDiffRequests.current, key);
    setFileDiffStatusByKey((current) => {
      const next = { ...current, [key]: "loading" as AsyncStatus };
      fileDiffStatusRef.current = next;
      return next;
    });
    setFileDiffErrorByKey((current) => ({ ...current, [key]: null }));
    try {
      const result = await getReviewSessionFileDiff(reviewSessionId, filePath, turnId);
      if (!isLatestRequest(fileDiffRequests.current, key, requestId)) return;
      setFileDiffByKey((current) => {
        const next = pruneRecordByLimit({ ...current, [key]: result }, maxCachedFileDiffs, [key]);
        fileDiffCacheKeys.current = new Set(Object.keys(next));
        return next;
      });
      setFileDiffStatusByKey((current) => {
        const next = pruneRecordByLimit({ ...current, [key]: "success" as AsyncStatus }, maxCachedFileDiffs, [...fileDiffCacheKeys.current, key]);
        fileDiffStatusRef.current = next;
        return next;
      });
      setFileDiffErrorByKey((current) => pruneRecordByLimit(current, maxCachedFileDiffs, [...fileDiffCacheKeys.current, key]));
    } catch (cause) {
      if (!isLatestRequest(fileDiffRequests.current, key, requestId)) return;
      setFileDiffErrorByKey((current) => ({ ...current, [key]: toAppError(cause) }));
      setFileDiffStatusByKey((current) => {
        const next = { ...current, [key]: "error" as AsyncStatus };
        fileDiffStatusRef.current = next;
        return next;
      });
    }
  }, [fileDiffByKey]);

  const loadInsight = useCallback(async (scope: ReviewSessionInsightScope) => {
    const key = reviewSessionInsightScopeKey(scope);
    if (!canRequestProgressiveResource(insightStatusRef.current[key])) {
      return;
    }
    const requestId = nextRequestId(insightRequests.current, key);
    setInsightStatusByScopeKey((current) => {
      const next = { ...current, [key]: "loading" as AsyncStatus };
      insightStatusRef.current = next;
      return next;
    });
    setInsightErrorByScopeKey((current) => ({ ...current, [key]: null }));
    try {
      const result = await getReviewSessionInsight(scope);
      if (!isLatestRequest(insightRequests.current, key, requestId)) return;
      setInsightByScopeKey((current) => ({ ...current, [key]: result }));
      setInsightStatusByScopeKey((current) => {
        const next = { ...current, [key]: "success" as AsyncStatus };
        insightStatusRef.current = next;
        return next;
      });
    } catch (cause) {
      if (!isLatestRequest(insightRequests.current, key, requestId)) return;
      setInsightErrorByScopeKey((current) => ({ ...current, [key]: toAppError(cause) }));
      setInsightStatusByScopeKey((current) => {
        const next = { ...current, [key]: "error" as AsyncStatus };
        insightStatusRef.current = next;
        return next;
      });
    }
  }, []);

  function preloadSessionResources(request: SessionPreloadRequest) {
    if (isPreloadDisabled()) return;
    const nextContext = preloadContextKey(request);
    if (preloadContext.current !== nextContext) {
      preloadContext.current = nextContext;
      preloadGeneration.current += 1;
      clearQueuedPreloads();
    }
    const generation = preloadGeneration.current;
    const scopedTurnId = request.selectedTurnId && request.selectedTurnId !== "all" ? request.selectedTurnId : undefined;
    if (scopedTurnId) {
      enqueuePreload({
        generation,
        key: `turn:${reviewSessionTurnKey(request.reviewSessionId, scopedTurnId)}`,
        run: () => loadTurn(request.reviewSessionId, scopedTurnId),
      });
    }
    if (request.nextTurnId && request.nextTurnId !== scopedTurnId) {
      enqueuePreload({
        generation,
        key: `turn:${reviewSessionTurnKey(request.reviewSessionId, request.nextTurnId)}`,
        run: () => loadTurn(request.reviewSessionId, request.nextTurnId as string),
      });
    }
    for (const filePath of preloadEligibleFiles(request.activeFiles, request.selectedFilePath)) {
      enqueuePreload({
        generation,
        key: `file:${reviewSessionFileDiffKey(request.reviewSessionId, filePath, scopedTurnId)}`,
        run: () => loadFileDiff(request.reviewSessionId, filePath, scopedTurnId),
      });
    }
  }

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    fileDiffCacheKeys.current = new Set();
    fileDiffStatusRef.current = {};
    setFileDiffByKey({});
    setFileDiffStatusByKey({});
    setFileDiffErrorByKey({});
  }, [repositoryPath]);

  return {
    sessions,
    sessionShellById,
    selectedSession,
    selectedSessionShell,
    selectedSessionId,
    listStatus,
    listError,
    shellStatusById,
    shellErrorById,
    detailStatus,
    detailError,
    turnStatusById,
    turnErrorById,
    fileDiffByKey,
    fileDiffStatusByKey,
    fileDiffErrorByKey,
    insightByScopeKey,
    insightStatusByScopeKey,
    insightErrorByScopeKey,
    refresh,
    selectSession,
    ensureSelectedSessionLoaded,
    ensureSelectedSessionShell,
    startManual,
    importLatestCodex,
    captureCurrent,
    load,
    loadSessionShell,
    loadTurn,
    loadFileDiff,
    loadInsight,
    preloadSessionResources,
  };

  function enqueuePreload(job: PreloadJob) {
    if (isStalePreloadGeneration(job.generation, preloadGeneration.current)) return;
    if (queuedPreloadKeys.current.has(job.key)) return;
    queuedPreloadKeys.current.add(job.key);
    preloadQueue.current.push(job);
    schedulePreloadPump();
  }

  function schedulePreloadPump() {
    if (preloadTimer.current !== null) return;
    preloadTimer.current = window.setTimeout(() => {
      preloadTimer.current = null;
      runPreloadQueue();
    }, preloadDelayMs);
  }

  function runPreloadQueue() {
    if (isPreloadDisabled()) {
      clearQueuedPreloads();
      return;
    }
    while (activePreloadCount.current < maxConcurrentPreloads && preloadQueue.current.length) {
      const job = preloadQueue.current.shift();
      if (!job) return;
      if (isStalePreloadGeneration(job.generation, preloadGeneration.current)) {
        queuedPreloadKeys.current.delete(job.key);
        continue;
      }
      activePreloadCount.current += 1;
      void job.run().finally(() => {
        activePreloadCount.current -= 1;
        queuedPreloadKeys.current.delete(job.key);
        if (preloadQueue.current.length) {
          schedulePreloadPump();
        }
      });
    }
  }

  function clearQueuedPreloads() {
    preloadQueue.current = [];
    queuedPreloadKeys.current.clear();
    if (preloadTimer.current !== null) {
      window.clearTimeout(preloadTimer.current);
      preloadTimer.current = null;
    }
  }
}

function readSelectedSessionPreference() {
  return window.localStorage.getItem(selectedSessionPreferenceKey);
}

function persistSelectedSession(id: string) {
  window.localStorage.setItem(selectedSessionPreferenceKey, id);
}

function clearSelectedSessionPreference() {
  window.localStorage.removeItem(selectedSessionPreferenceKey);
}

function pickSelectedSessionId(sessions: ReviewSessionSummary[], preferredId: string | null) {
  if (preferredId && sessions.some((session) => session.id === preferredId)) {
    return preferredId;
  }
  return sessions[0]?.id ?? null;
}

function filterSessionRecord<T>(record: Record<string, T>, sessions: ReviewSessionSummary[]) {
  const validIds = new Set(sessions.map((session) => session.id));
  return Object.fromEntries(Object.entries(record).filter(([id]) => validIds.has(id)));
}

function shellFromDetails(details: ReviewSessionDetails): ReviewSessionShell {
  return {
    id: details.id,
    status: details.status,
    createdAt: details.createdAt,
    updatedAt: details.updatedAt,
    agentSessionId: details.agentSessionId,
    title: details.title,
    agentName: details.agentName,
    agentSource: details.agentSource,
    repositoryPath: details.repositoryPath,
    branchAtStart: details.branchAtStart,
    baseCommit: details.baseCommit,
    agentStatus: details.agentStatus,
    startedAt: details.startedAt,
    endedAt: details.endedAt,
    beforeSnapshot: details.beforeSnapshot,
    currentSnapshot: details.currentSnapshot,
    reviewFiles: details.reviewFiles,
    turns: details.turns.map(shellTurnFrom),
  };
}

function shellTurnFrom(turn: SessionTurn): SessionTurnShell {
  return {
    id: turn.id,
    sessionId: turn.sessionId,
    index: turn.index,
    userMessageSummary: turn.userMessageSummary,
    assistantMessageSummary: turn.assistantMessageSummary,
    startedAt: turn.startedAt,
    endedAt: turn.endedAt,
    changedFiles: turn.changedFiles,
    eventCounts: turn.eventCounts,
    status: turn.status,
  };
}

function shellToDetails(shell?: ReviewSessionShell): ReviewSessionDetails | null {
  if (!shell) return null;
  return {
    id: shell.id,
    status: shell.status,
    createdAt: shell.createdAt,
    updatedAt: shell.updatedAt,
    agentSessionId: shell.agentSessionId,
    title: shell.title,
    agentName: shell.agentName,
    agentSource: shell.agentSource,
    repositoryPath: shell.repositoryPath,
    branchAtStart: shell.branchAtStart,
    baseCommit: shell.baseCommit,
    agentStatus: shell.agentStatus,
    startedAt: shell.startedAt,
    endedAt: shell.endedAt,
    beforeSnapshot: shell.beforeSnapshot,
    currentSnapshot: shell.currentSnapshot,
    reviewFiles: shell.reviewFiles,
    turns: shell.turns.map(turnFromShell),
  };
}

function turnFromShell(turn: SessionTurnShell): SessionTurn {
  return {
    id: turn.id,
    sessionId: turn.sessionId,
    index: turn.index,
    userMessageSummary: turn.userMessageSummary,
    assistantMessageSummary: turn.assistantMessageSummary,
    startedAt: turn.startedAt,
    endedAt: turn.endedAt,
    changedFiles: turn.changedFiles,
    status: turn.status,
    commands: [],
    transcript: [],
    events: [],
    eventCounts: turn.eventCounts,
  };
}

function updateTurnDetail(
  detailsById: Record<string, ReviewSessionDetails>,
  shellsById: Record<string, ReviewSessionShell>,
  reviewSessionId: string,
  turn: SessionTurn,
) {
  const current = detailsById[reviewSessionId] ?? shellToDetails(shellsById[reviewSessionId]);
  if (!current) return detailsById;

  return {
    ...detailsById,
    [reviewSessionId]: {
      ...current,
      turns: mergeTurnDetail(current.turns, turn),
    },
  };
}

function nextRequestId(requests: Record<string, number>, key: string) {
  requests[key] = (requests[key] ?? 0) + 1;
  return requests[key];
}

function isLatestRequest(requests: Record<string, number>, key: string, requestId: number) {
  return requests[key] === requestId;
}

function isPreloadDisabled() {
  return window.localStorage.getItem(preloadDisabledPreferenceKey) === "true";
}

function toAppError(cause: unknown): AppError {
  if (cause && typeof cause === "object" && "code" in cause && "message" in cause) {
    const error = cause as AppError;
    return {
      code: error.code,
      message: error.message,
      recoverable: error.recoverable,
      details: error.details,
    };
  }

  return {
    code: "RuntimeUnavailable",
    message: cause instanceof Error ? cause.message : "Unable to reach the desktop runtime",
    recoverable: true,
  };
}
