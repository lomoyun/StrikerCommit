import { useCallback, useState } from "react";
import { getFileDiff, getGitBranchCycle, getGitBranchLog, getGitVisualization, getRepositoryStatus, switchGitBranch as switchGitBranchCommand } from "../../lib/tauri/repository";
import type { AppError, AsyncStatus, FileChange, FileDiff, GitBranchCycle, GitCommitNode, GitVisualization, RepositoryStatus } from "../../types/contracts";

const repositoryPathPreferenceKey = "adw.repositoryPath";
const selectedFilePreferenceKey = "adw.selectedFilePath";

interface RepositoryWorkspaceState {
  repositoryPath: string;
  repositoryStatus: RepositoryStatus | null;
  gitVisualization: GitVisualization | null;
  gitBranchCycle: GitBranchCycle | null;
  selectedFile: FileChange | null;
  selectedDiff: FileDiff | null;
  gitBranchLogs: Record<string, GitCommitNode[]>;
  gitBranchLogStatus: AsyncStatus;
  gitBranchCycleStatus: AsyncStatus;
  status: AsyncStatus;
  diffStatus: AsyncStatus;
  error: AppError | null;
  diffError: AppError | null;
  gitBranchLogError: AppError | null;
  gitBranchCycleError: AppError | null;
  setRepositoryPath: (path: string) => void;
  refreshRepository: (pathOverride?: string) => Promise<void>;
  selectFile: (change: FileChange) => Promise<void>;
  loadGitBranchLog: (branchName: string) => Promise<void>;
  loadGitBranchCycle: (branchName: string, capturedBaseCommit?: string, assignedBaseCommit?: string) => Promise<void>;
  switchGitBranch: (branchName: string) => Promise<void>;
}

export function useRepositoryWorkspace(): RepositoryWorkspaceState {
  const [repositoryPath, setRepositoryPathState] = useState(readRepositoryPathPreference);
  const [repositoryStatus, setRepositoryStatus] = useState<RepositoryStatus | null>(null);
  const [gitVisualization, setGitVisualization] = useState<GitVisualization | null>(null);
  const [gitBranchCycle, setGitBranchCycle] = useState<GitBranchCycle | null>(null);
  const [selectedFile, setSelectedFile] = useState<FileChange | null>(null);
  const [selectedDiff, setSelectedDiff] = useState<FileDiff | null>(null);
  const [gitBranchLogs, setGitBranchLogs] = useState<Record<string, GitCommitNode[]>>({});
  const [gitBranchLogStatus, setGitBranchLogStatus] = useState<AsyncStatus>("idle");
  const [gitBranchCycleStatus, setGitBranchCycleStatus] = useState<AsyncStatus>("idle");
  const [status, setStatus] = useState<AsyncStatus>("idle");
  const [diffStatus, setDiffStatus] = useState<AsyncStatus>("idle");
  const [error, setError] = useState<AppError | null>(null);
  const [diffError, setDiffError] = useState<AppError | null>(null);
  const [gitBranchLogError, setGitBranchLogError] = useState<AppError | null>(null);
  const [gitBranchCycleError, setGitBranchCycleError] = useState<AppError | null>(null);

  const clearRepositoryResult = useCallback(() => {
    setRepositoryStatus(null);
    setGitVisualization(null);
    setGitBranchCycle(null);
    setSelectedFile(null);
    setSelectedDiff(null);
    setGitBranchLogs({});
    setGitBranchCycleStatus("idle");
    setStatus("idle");
    setDiffStatus("idle");
    setError(null);
    setDiffError(null);
    setGitBranchLogError(null);
    setGitBranchCycleError(null);
  }, []);

  const setRepositoryPath = useCallback((path: string) => {
    setRepositoryPathState(path);
    if (path.trim()) {
      window.localStorage.setItem(repositoryPathPreferenceKey, path);
    } else {
      window.localStorage.removeItem(repositoryPathPreferenceKey);
    }
  }, []);

  const refreshRepository = useCallback(async (pathOverride?: string) => {
    const targetPath = pathOverride ?? repositoryPath;
    const repositoryChanged = Boolean(pathOverride && pathOverride !== repositoryStatus?.path);

    if (pathOverride) {
      setRepositoryPath(pathOverride);
    }

    if (!targetPath.trim()) {
      clearRepositoryResult();
      return;
    }
    if (repositoryChanged) {
      clearRepositoryResult();
    }

    setStatus("loading");
    setError(null);
    setDiffError(null);

    try {
      const [statusResult, gitResult] = await Promise.all([
        getRepositoryStatus(targetPath),
        getGitVisualization(targetPath),
      ]);
      setRepositoryStatus(statusResult);
      setGitVisualization(gitResult);
      setGitBranchLogs({});
      window.localStorage.setItem(repositoryPathPreferenceKey, targetPath);
      const persistedFile = restoreSelectedFile(statusResult);
      setSelectedFile(persistedFile);
      if (persistedFile) {
        try {
          setDiffStatus("loading");
          const diff = await getFileDiff(targetPath, persistedFile.path);
          setSelectedDiff(diff);
          setDiffStatus("success");
        } catch (cause) {
          setSelectedDiff(null);
          setDiffError(toAppError(cause));
          setDiffStatus("error");
        }
      } else {
        setSelectedDiff(null);
        setDiffStatus("idle");
      }
      setStatus("success");
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
    }
  }, [clearRepositoryResult, repositoryPath, repositoryStatus?.path, setRepositoryPath]);

  const selectFile = useCallback(
    async (change: FileChange) => {
      if (!repositoryStatus) {
        return;
      }

      setSelectedFile(change);
      window.localStorage.setItem(selectedFilePreferenceKey, change.path);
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

  const loadGitBranchLog = useCallback(async (branchName: string) => {
    if (gitBranchLogs[branchName]) {
      return;
    }

    setGitBranchLogStatus("loading");
    setGitBranchLogError(null);

    try {
      const result = await getGitBranchLog(repositoryPath, branchName);
      setGitBranchLogs((current) => ({ ...current, [result.branchName]: result.commits }));
      setGitBranchLogStatus("success");
    } catch (cause) {
      setGitBranchLogError(toAppError(cause));
      setGitBranchLogStatus("error");
    }
  }, [gitBranchLogs, repositoryPath]);

  const loadGitBranchCycle = useCallback(async (branchName: string, capturedBaseCommit?: string, assignedBaseCommit?: string) => {
    const targetPath = repositoryStatus?.path ?? repositoryPath;
    if (!targetPath.trim() || !branchName.trim()) {
      return;
    }
    setGitBranchCycleStatus("loading");
    setGitBranchCycleError(null);
    try {
      const result = await getGitBranchCycle({
        repositoryPath: targetPath,
        branchName,
        assignedBaseCommit,
        capturedBaseCommit,
      });
      setGitBranchCycle(result);
      setGitBranchCycleStatus("success");
    } catch (cause) {
      setGitBranchCycle(null);
      setGitBranchCycleError(toAppError(cause));
      setGitBranchCycleStatus("error");
    }
  }, [repositoryPath, repositoryStatus?.path]);

  const switchGitBranch = useCallback(async (branchName: string) => {
    const targetPath = repositoryStatus?.path ?? repositoryPath;
    setStatus("loading");
    setError(null);

    try {
      await switchGitBranchCommand(targetPath, branchName);
      await refreshRepository(targetPath);
    } catch (cause) {
      const appError = toAppError(cause);
      setError(appError);
      setStatus("error");
      throw appError;
    }
  }, [refreshRepository, repositoryPath, repositoryStatus?.path]);

  return {
    repositoryPath,
    repositoryStatus,
    gitVisualization,
    gitBranchCycle,
    selectedFile,
    selectedDiff,
    gitBranchLogs,
    gitBranchLogStatus,
    gitBranchCycleStatus,
    status,
    diffStatus,
    error,
    diffError,
    gitBranchLogError,
    gitBranchCycleError,
    setRepositoryPath,
    refreshRepository,
    selectFile,
    loadGitBranchLog,
    loadGitBranchCycle,
    switchGitBranch,
  };
}

function readRepositoryPathPreference() {
  return window.localStorage.getItem(repositoryPathPreferenceKey) ?? "";
}

function restoreSelectedFile(status: RepositoryStatus) {
  const selectedPath = window.localStorage.getItem(selectedFilePreferenceKey);
  if (!selectedPath) return null;
  const file = status.changes.find((change) => change.path === selectedPath) ?? null;
  if (!file) {
    window.localStorage.removeItem(selectedFilePreferenceKey);
  }
  return file;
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
