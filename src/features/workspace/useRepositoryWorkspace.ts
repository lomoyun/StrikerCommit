import { useCallback, useState } from "react";
import { getFileDiff, getRepositoryStatus } from "../../lib/tauri/repository";
import type { AppError, AsyncStatus, FileChange, FileDiff, RepositoryStatus } from "../../types/contracts";

const defaultRepositoryPath = "E:\\projects\\StrikerCommit";

interface RepositoryWorkspaceState {
  repositoryPath: string;
  repositoryStatus: RepositoryStatus | null;
  selectedFile: FileChange | null;
  selectedDiff: FileDiff | null;
  status: AsyncStatus;
  diffStatus: AsyncStatus;
  error: AppError | null;
  diffError: AppError | null;
  setRepositoryPath: (path: string) => void;
  refreshRepository: (pathOverride?: string) => Promise<void>;
  selectFile: (change: FileChange) => Promise<void>;
}

export function useRepositoryWorkspace(): RepositoryWorkspaceState {
  const [repositoryPath, setRepositoryPath] = useState(defaultRepositoryPath);
  const [repositoryStatus, setRepositoryStatus] = useState<RepositoryStatus | null>(null);
  const [selectedFile, setSelectedFile] = useState<FileChange | null>(null);
  const [selectedDiff, setSelectedDiff] = useState<FileDiff | null>(null);
  const [status, setStatus] = useState<AsyncStatus>("idle");
  const [diffStatus, setDiffStatus] = useState<AsyncStatus>("idle");
  const [error, setError] = useState<AppError | null>(null);
  const [diffError, setDiffError] = useState<AppError | null>(null);

  const refreshRepository = useCallback(async (pathOverride?: string) => {
    const targetPath = pathOverride ?? repositoryPath;

    if (pathOverride) {
      setRepositoryPath(pathOverride);
    }

    setStatus("loading");
    setError(null);

    try {
      const result = await getRepositoryStatus(targetPath);
      setRepositoryStatus(result);
      setSelectedFile(null);
      setSelectedDiff(null);
      setStatus("success");
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
    }
  }, [repositoryPath]);

  const selectFile = useCallback(
    async (change: FileChange) => {
      if (!repositoryStatus) {
        return;
      }

      setSelectedFile(change);
      setDiffStatus("loading");
      setDiffError(null);

      try {
        const result = await getFileDiff(repositoryStatus.path, change.path);
        setSelectedDiff(result);
        setDiffStatus("success");
      } catch (cause) {
        setDiffError(toAppError(cause));
        setDiffStatus("error");
      }
    },
    [repositoryStatus],
  );

  return {
    repositoryPath,
    repositoryStatus,
    selectedFile,
    selectedDiff,
    status,
    diffStatus,
    error,
    diffError,
    setRepositoryPath,
    refreshRepository,
    selectFile,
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
