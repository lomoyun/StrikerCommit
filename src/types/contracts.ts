export interface AppHealth {
  appName: string;
  version: string;
  runtime: string;
}

export interface AppError {
  code: string;
  message: string;
  recoverable: boolean;
  details?: string;
}

export type FileChangeStatus = "modified" | "added" | "deleted" | "untracked" | "renamed";

export interface FileChange {
  path: string;
  status: FileChangeStatus;
  isBinary: boolean;
  additions: number;
  deletions: number;
}

export interface RepositoryStatus {
  path: string;
  branch: string;
  head: string;
  isDirty: boolean;
  scanStartedAt: string;
  scanDurationMs: number;
  changes: FileChange[];
  warnings: string[];
}

export type FileDiffKind = "text" | "binary" | "tooLarge" | "unavailable";

export interface DiffHunk {
  header: string;
  lines: string[];
}

export interface FileDiff {
  path: string;
  kind: FileDiffKind;
  hunks: DiffHunk[];
  warning?: string;
}

export type AsyncStatus = "idle" | "loading" | "success" | "error";
