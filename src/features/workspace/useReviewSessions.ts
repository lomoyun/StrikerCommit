import { useCallback, useEffect, useState } from "react";
import { getReviewSession, listReviewSessions, refreshReviewSession, startManualReviewSession } from "../../lib/tauri/sessions";
import type { AppError, AsyncStatus, ReviewSessionDetails, ReviewSessionSummary } from "../../types/contracts";

interface ReviewSessionsState {
  sessions: ReviewSessionSummary[];
  selectedSession: ReviewSessionDetails | null;
  status: AsyncStatus;
  error: AppError | null;
  refresh: (repositoryPath?: string) => Promise<void>;
  startManual: (repositoryPath: string, title: string) => Promise<void>;
  captureCurrent: (reviewSessionId: string) => Promise<void>;
  load: (reviewSessionId: string) => Promise<void>;
}

export function useReviewSessions(repositoryPath: string): ReviewSessionsState {
  const [sessions, setSessions] = useState<ReviewSessionSummary[]>([]);
  const [selectedSession, setSelectedSession] = useState<ReviewSessionDetails | null>(null);
  const [status, setStatus] = useState<AsyncStatus>("idle");
  const [error, setError] = useState<AppError | null>(null);

  const refresh = useCallback(async (pathOverride?: string) => {
    const path = pathOverride ?? repositoryPath;
    if (!path.trim()) return;

    setStatus("loading");
    setError(null);
    try {
      setSessions(await listReviewSessions(path));
      setStatus("success");
    } catch (cause) {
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
      await refresh(path);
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
      await refresh(result.detail.repositoryPath);
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
    }
  }, [refresh]);

  const load = useCallback(async (reviewSessionId: string) => {
    setStatus("loading");
    setError(null);
    try {
      const result = await getReviewSession(reviewSessionId);
      setSelectedSession(result.detail);
      setStatus("success");
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { sessions, selectedSession, status, error, refresh, startManual, captureCurrent, load };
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
