import type {
  CleanupSuggestion,
  CommitSuggestion,
  FileChange,
  RepositoryStatus,
  SessionTurn,
  SummaryResult,
  Task,
} from "./contracts";

export type AgentSessionStatus = "running" | "completed" | "failed" | "interrupted";
export type ReviewSessionStatus = "reviewing" | "cleanup_needed" | "ready_to_commit" | "committed";
export type ReviewFileGroup = "task" | "related" | "debug" | "temp";
export type ReviewFileRole = "core_change" | "test" | "config" | "doc" | "generated" | "unknown";
export type ReviewDecision = "pending" | "keep" | "stage_candidate" | "ignore" | "delete_candidate" | "exclude_from_commit";
export type RiskLevel = "low" | "medium" | "high";
export type CommitCheckStatus = "passed" | "warning" | "failed";

export type RiskReasonType =
  | "large_diff"
  | "deleted_file"
  | "config_change"
  | "backend_frontend_crossing"
  | "test_missing"
  | "cleanup_pending";

export interface CommandRun {
  command: string;
  status: "success" | "failed" | "skipped";
  exitCode?: number;
  startedAt?: string;
  durationMs?: number;
  outputSummary?: string;
}

export interface AgentSession {
  id: string;
  title: string;
  prompt: string;
  agentName: string;
  repositoryPath: string;
  branchAtStart: string;
  baseCommit: string;
  startedAt: string;
  endedAt?: string;
  status: AgentSessionStatus;
  commands: CommandRun[];
}

export interface GitSnapshot {
  id: string;
  repositoryPath: string;
  branch: string;
  headCommit: string;
  isDirty: boolean;
  capturedAt: string;
  changedFiles: FileChange[];
}

export interface ReviewFile extends FileChange {
  group: ReviewFileGroup;
  role: ReviewFileRole;
  decision: ReviewDecision;
  reason?: string;
}

export interface RiskReason {
  type: RiskReasonType;
  message: string;
  relatedFiles: string[];
}

export interface RiskAssessment {
  level: RiskLevel;
  score: number;
  reasons: RiskReason[];
  impactedAreas: string[];
  suggestedVerification: string[];
}

export interface CommitCheck {
  label: string;
  status: CommitCheckStatus;
  reason?: string;
}

export interface CommitPlan {
  type: string;
  scope?: string;
  message: string;
  body?: string;
  confidence: number;
  recommendedFiles: string[];
  excludedFiles: string[];
  splitSuggestions: string[];
  checklist: CommitCheck[];
}

export interface ReviewSession {
  id: string;
  status: ReviewSessionStatus;
  task: Task | null;
  agentSession: AgentSession;
  beforeSnapshot: GitSnapshot;
  currentSnapshot: GitSnapshot;
  reviewFiles: ReviewFile[];
  turns: SessionTurn[];
  cleanupSuggestions: CleanupSuggestion[];
  summary: SummaryResult | null;
  riskAssessment: RiskAssessment;
  commitPlan: CommitPlan;
}

export interface BuildReviewSessionInput {
  repositoryPath: string;
  repositoryStatus: RepositoryStatus;
  selectedTask: Task | null;
  summary: SummaryResult | null;
  cleanup: CleanupSuggestion[];
  commit: CommitSuggestion | null;
  commands?: CommandRun[];
}
