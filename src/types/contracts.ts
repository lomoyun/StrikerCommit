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

export type TaskStatus = "active" | "archived";

export interface Task {
  id: string;
  title: string;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
  archivedAt?: string;
}

export interface CreateTaskInput {
  title: string;
}

export interface ChangeStats {
  changedFiles: number;
  additions: number;
  deletions: number;
}

export interface TaskSnapshot {
  taskId: string;
  repositoryPath: string;
  branch: string;
  prompt?: string;
  summary?: string;
  changeStats: ChangeStats;
  createdAt: string;
}

export interface CreateTaskSnapshotInput {
  taskId: string;
  repositoryPath: string;
  branch: string;
  prompt?: string;
  summary?: string;
  changeStats: ChangeStats;
}

export interface GenerateSummaryInput {
  repositoryPath: string;
}

export type SummaryMode = "ai" | "rules";

export interface SummaryResult {
  mode: SummaryMode;
  mainChanges: string[];
  possibleImpact: string[];
  suggestedVerification: string[];
  warnings: string[];
}

export interface AnalyzeCleanupInput {
  repositoryPath: string;
}

export type CleanupCategory = "debug" | "temp" | "cache" | "log" | "buildArtifact" | "untracked" | "other";

export type CleanupAction = "commit" | "review" | "delete" | "ignore";

export interface CleanupSuggestion {
  path: string;
  category: CleanupCategory;
  action: CleanupAction;
  reason: string;
  requiresConfirmation: boolean;
}

export interface GenerateCommitSuggestionInput {
  repositoryPath: string;
}

export interface CommitSuggestion {
  type: string;
  message: string;
  body?: string;
  splitSuggestions: string[];
  confidence: number;
  warnings: string[];
}

export type AsyncStatus = "idle" | "loading" | "success" | "error";
