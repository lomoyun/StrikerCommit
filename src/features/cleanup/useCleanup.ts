import { useCallback, useState } from "react";
import { analyzeCleanup } from "../../lib/tauri/cleanup";
import type { AppError, AsyncStatus, CleanupSuggestion } from "../../types/contracts";

interface CleanupState {
  data: CleanupSuggestion[];
  status: AsyncStatus;
  error: AppError | null;
  refresh: (repositoryPath: string) => Promise<void>;
}

export function useCleanup(): CleanupState {
  const [data, setData] = useState<CleanupSuggestion[]>([]);
  const [status, setStatus] = useState<AsyncStatus>("idle");
  const [error, setError] = useState<AppError | null>(null);

  const refresh = useCallback(async (repositoryPath: string) => {
    setStatus("loading");
    setError(null);

    try {
      setData(await analyzeCleanup({ repositoryPath }));
      setStatus("success");
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
    }
  }, []);

  return {
    data,
    status,
    error,
    refresh,
  };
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
