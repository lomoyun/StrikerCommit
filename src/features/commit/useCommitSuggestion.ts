import { useCallback, useState } from "react";
import { generateCommitSuggestion } from "../../lib/tauri/commit";
import type { AppError, AsyncStatus, CommitSuggestion } from "../../types/contracts";

interface CommitSuggestionState {
  data: CommitSuggestion | null;
  status: AsyncStatus;
  error: AppError | null;
  refresh: (repositoryPath: string) => Promise<CommitSuggestion | null>;
}

export function useCommitSuggestion(): CommitSuggestionState {
  const [data, setData] = useState<CommitSuggestion | null>(null);
  const [status, setStatus] = useState<AsyncStatus>("idle");
  const [error, setError] = useState<AppError | null>(null);

  const refresh = useCallback(async (repositoryPath: string) => {
    setStatus("loading");
    setError(null);

    try {
      const result = await generateCommitSuggestion({ repositoryPath });
      setData(result);
      setStatus("success");
      return result;
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
      return null;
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
