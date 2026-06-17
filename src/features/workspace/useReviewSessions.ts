import { useCallback, useEffect, useRef, useState } from "react";
import { importLatestCodexSession } from "../../lib/tauri/codexSessions";
import { getReviewSession, getReviewSessionTurn, listReviewSessions, refreshReviewSession, startManualReviewSession } from "../../lib/tauri/sessions";
import type { AppError, AsyncStatus, ReviewSessionDetails, ReviewSessionSummary } from "../../types/contracts";

const selectedSessionPreferenceKey = "adw.selectedReviewSessionId";

interface ReviewSessionsState {
  sessions: ReviewSessionSummary[];
  selectedSession: ReviewSessionDetails | null;
  status: AsyncStatus;
  error: AppError | null;
  refresh: (repositoryPath?: string) => Promise<void>;
  startManual: (repositoryPath: string, title: string) => Promise<void>;
  importLatestCodex: (repositoryPath: string) => Promise<void>;
  captureCurrent: (reviewSessionId: string) => Promise<void>;
  load: (reviewSessionId: string) => Promise<void>;
  loadTurn: (reviewSessionId: string, turnId: string) => Promise<void>;
}

export function useReviewSessions(repositoryPath: string): ReviewSessionsState {
  const [sessions, setSessions] = useState<ReviewSessionSummary[]>([]);
  const [selectedSession, setSelectedSession] = useState<ReviewSessionDetails | null>(null);
  const [status, setStatus] = useState<AsyncStatus>("idle");
  const [error, setError] = useState<AppError | null>(null);
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const turnRequest = useRef(0);

  const refresh = useCallback(async (pathOverride?: string) => {
    const path = pathOverride ?? repositoryPath;
    if (!path.trim()) return;

    const requestId = ++listRequest.current;
    setStatus("loading");
    setError(null);
    try {
      const result = await listReviewSessions(path);
      if (requestId !== listRequest.current) return;
      setSessions(result);
      setStatus("success");
    } catch (cause) {
      if (requestId !== listRequest.current) return;
      setError(toAppError(cause));
      setStatus("error");
    }
  }, [repositoryPath]);

  const startManual = useCallback(async (path: string, title: string) => {
    setStatus("loading");
    setError(null);
    try {
      const result = await startManualReviewSession({ repositoryPath: path, title });
      setSelectedSession(result.detail);
      persistSelectedSession(result.detail.id);
      await refresh(path);
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
    }
  }, [refresh]);

  const importLatestCodex = useCallback(async (path: string) => {
    setStatus("loading");
    setError(null);
    try {
      const result = await importLatestCodexSession(path);
      setSelectedSession(result.detail);
      persistSelectedSession(result.detail.id);
      await refresh(result.detail.repositoryPath);
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
    }
  }, [refresh]);

  const captureCurrent = useCallback(async (reviewSessionId: string) => {
    setStatus("loading");
    setError(null);
    try {
      const result = await refreshReviewSession({ reviewSessionId });
      setSelectedSession(result.detail);
      persistSelectedSession(result.detail.id);
      await refresh(result.detail.repositoryPath);
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
    }
  }, [refresh]);

  const load = useCallback(async (reviewSessionId: string) => {
    const requestId = ++detailRequest.current;
    setStatus("loading");
    setError(null);
    try {
      const result = await getReviewSession(reviewSessionId);
      if (requestId !== detailRequest.current) return;
      setSelectedSession(result.detail);
      persistSelectedSession(result.detail.id);
      setStatus("success");
    } catch (cause) {
      if (requestId !== detailRequest.current) return;
      setError(toAppError(cause));
      setStatus("error");
    }
  }, []);

  const loadTurn = useCallback(async (reviewSessionId: string, turnId: string) => {
    const requestId = ++turnRequest.current;
    setError(null);
    try {
      const turn = await getReviewSessionTurn(reviewSessionId, turnId);
      if (requestId !== turnRequest.current) return;
      setSelectedSession((current) => {
        if (!current || current.id !== reviewSessionId) return current;
        return {
          ...current,
          turns: current.turns.map((item) => item.id === turn.id ? turn : item),
        };
      });
    } catch (cause) {
      if (requestId !== turnRequest.current) return;
      setError(toAppError(cause));
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (selectedSession || !sessions.length) {
      return;
    }
    const persistedId = window.localStorage.getItem(selectedSessionPreferenceKey);
    if (persistedId && sessions.some((session) => session.id === persistedId)) {
      void load(persistedId);
    }
  }, [load, selectedSession, sessions]);

  return { sessions, selectedSession, status, error, refresh, startManual, importLatestCodex, captureCurrent, load, loadTurn };
}

function persistSelectedSession(id: string) {
  window.localStorage.setItem(selectedSessionPreferenceKey, id);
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
