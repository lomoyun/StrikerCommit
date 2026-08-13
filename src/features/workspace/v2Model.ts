import type {
  CleanupSuggestion,
  CommitSuggestion,
  FileChange,
  FileDiff,
  GitVisualization,
  RepositoryStatus,
  ReviewSessionDetails,
  ReviewSessionSummary,
  SummaryResult,
  Task,
} from "../../types/contracts";
import type { ReviewSession } from "../../types/reviewSession";
import { repositoryStatusFromSnapshot, keepDiffForStatus, restorePersistedReviewSession } from "./persistedActivityModel";
import { buildReviewSession } from "./reviewSessionModel";
import { v2CopyEn } from "../../lib/i18n/v2CopyEn";

export type ThemeMode = "dark" | "light";
export type ReviewDiffMode = "unified" | "sideBySide";
export type ActivityStatus = "Reviewing" | "Committed" | "Cleanup Needed" | "Risk Medium" | "Draft";
export type ReviewGroupId = "taskFiles" | "relatedFiles" | "debugFiles" | "tempFiles";

export interface ActivityCard {
  id: string;
  title: string;
  status: ActivityStatus;
  source: string;
  time: string;
  branch: string;
  headCommit: string;
  fileCount: number;
  turnCount: number;
  additions: number;
  deletions: number;
  taskGroup?: ActivityTaskGroup;
}

export interface ActivityTaskGroup {
  id: string;
  title: string;
}

export interface ActivityListGroup {
  id: string;
  taskGroup: ActivityTaskGroup | null;
  activities: ActivityCard[];
}

export interface ActivitySessionContext {
  id: string;
  title: string;
  branch: string;
  baseCommit: string;
  currentHead: string;
  capturedAt: string;
  reviewFileCount: number;
  turnCount: number;
}

export interface ReviewGroup {
  id: ReviewGroupId;
  title: string;
  files: FileChange[];
}

export interface ReviewContext {
  title: string;
  startedAt: string;
  endedAt: string;
  agent: string;
  duration: string;
  prompt: string;
  commands: string[];
}

export interface V2Data {
  mode: "demo" | "live";
  repositoryPath: string;
  branch: string;
  statusLabel: string;
  riskLabel: string;
  repositoryStatus: RepositoryStatus;
  gitVisualization: GitVisualization | null;
  activities: ActivityCard[];
  selectedActivityId: string | null;
  activitySession: ActivitySessionContext | null;
  review: ReviewContext;
  fileGroups: ReviewGroup[];
  selectedDiff: FileDiff | null;
  summary: SummaryResult | null;
  cleanup: CleanupSuggestion[];
  commit: CommitSuggestion | null;
  reviewSession: ReviewSession;
}

export function buildLiveV2Data(input: {
  repositoryPath: string;
  repositoryStatus: RepositoryStatus | null;
  gitVisualization?: GitVisualization | null;
  selectedDiff: FileDiff | null;
  selectedTask: Task | null;
  reviewSessions?: ReviewSessionSummary[];
  selectedReviewSession?: ReviewSessionDetails | null;
  selectedReviewSessionId?: string | null;
  summary: SummaryResult | null;
  cleanup: CleanupSuggestion[];
  commit: CommitSuggestion | null;
}): V2Data | null {
  if (!input.repositoryStatus) {
    return null;
  }

  const title = input.selectedTask?.title ?? v2CopyEn.models.v2.currentReview;
  const activitySession = input.selectedReviewSession ? buildActivitySession(input.selectedReviewSession) : null;
  const displayStatus = input.selectedReviewSession
    ? repositoryStatusFromSnapshot(input.selectedReviewSession.currentSnapshot)
    : input.repositoryStatus;
  const buildInput = {
    cleanup: input.cleanup,
    commit: input.commit,
    repositoryPath: input.repositoryPath,
    repositoryStatus: displayStatus,
    selectedTask: input.selectedTask,
    summary: input.summary,
  };
  const reviewSession = input.selectedReviewSession
    ? restorePersistedReviewSession(buildReviewSession(buildInput), input.selectedReviewSession, buildInput)
    : buildReviewSession(buildInput);
  const selectedDiff = keepDiffForStatus(input.selectedDiff, displayStatus);

  return {
    mode: "live",
    repositoryPath: input.repositoryPath,
    branch: displayStatus.branch,
    statusLabel: reviewSession.status,
    riskLabel: riskLabel(reviewSession.riskAssessment.level),
    repositoryStatus: displayStatus,
    gitVisualization: input.gitVisualization ?? null,
    activities: buildActivities(displayStatus, title, input.reviewSessions, input.selectedTask),
    selectedActivityId: input.selectedReviewSessionId ?? input.selectedReviewSession?.id ?? input.reviewSessions?.[0]?.id ?? null,
    activitySession,
    review: {
      title: activitySession?.title ?? title,
      startedAt: formatEpoch(input.selectedReviewSession?.startedAt ?? input.selectedTask?.createdAt),
      endedAt: input.selectedTask?.archivedAt ? formatEpoch(input.selectedTask.archivedAt) : v2CopyEn.models.v2.inProgress,
      agent: input.selectedReviewSession?.agentName ?? "ADW",
      duration: v2CopyEn.models.v2.liveSession,
      prompt: input.summary?.mainChanges[0] ?? v2CopyEn.models.v2.noPromptCaptured,
      commands: ["git status", "git diff", "npm run lint", "npm run build"],
    },
    fileGroups: groupReviewFiles(displayStatus.changes),
    selectedDiff,
    summary: input.summary,
    cleanup: input.cleanup,
    commit: input.commit,
    reviewSession,
  };
}

export function groupReviewFiles(changes: FileChange[]): ReviewGroup[] {
  const tempFiles = changes.filter((change) => isTempFile(change.path));
  const debugFiles = changes.filter((change) => !isTempFile(change.path) && isDebugFile(change.path));
  const relatedFiles = changes.filter((change) => !isTempFile(change.path) && !isDebugFile(change.path) && isRelatedFile(change.path));
  const taskFiles = changes.filter((change) => !isTempFile(change.path) && !isDebugFile(change.path) && !isRelatedFile(change.path) && isTaskFile(change.path));

  return [
    { id: "taskFiles", title: v2CopyEn.models.v2.groupTaskFiles, files: taskFiles },
    { id: "relatedFiles", title: v2CopyEn.models.v2.groupRelatedFiles, files: relatedFiles },
    { id: "debugFiles", title: v2CopyEn.models.v2.groupDebugFiles, files: debugFiles },
    { id: "tempFiles", title: v2CopyEn.models.v2.groupTempFiles, files: tempFiles },
  ] satisfies ReviewGroup[];
}

export function groupActivitiesByTask(activities: ActivityCard[]): ActivityListGroup[] {
  const groups = new Map<string, ActivityListGroup>();
  activities.forEach((activity) => {
    const id = activity.taskGroup?.id ?? "unassigned";
    const existing = groups.get(id) ?? { id, taskGroup: activity.taskGroup ?? null, activities: [] };
    existing.activities.push(activity);
    groups.set(id, existing);
  });
  return [...groups.values()];
}

function buildActivities(status: RepositoryStatus, title: string, sessions: ReviewSessionSummary[] = [], selectedTask: Task | null): ActivityCard[] {
  if (sessions.length) {
    return sessions.map((session) => ({
      id: session.id,
      title: session.title,
      status: activityStatus(session.status, session.isDirty),
      source: session.agentSource ?? "unknown",
      time: formatEpoch(session.updatedAt),
      branch: session.branch,
      headCommit: session.headCommit,
      fileCount: session.fileCount,
      turnCount: session.turnCount ?? 0,
      additions: session.additions,
      deletions: session.deletions,
    }));
  }

  if (!status.changes.length) {
    return [];
  }

  return [{
    id: "current",
    title,
    status: status.isDirty ? "Reviewing" : "Committed",
    source: "live",
    time: v2CopyEn.models.v2.now,
    branch: status.branch,
    headCommit: status.head,
    fileCount: status.changes.length,
    turnCount: 1,
    additions: status.changes.reduce((total, change) => total + change.additions, 0),
    deletions: status.changes.reduce((total, change) => total + change.deletions, 0),
    taskGroup: selectedTask ? { id: selectedTask.id, title: selectedTask.title } : undefined,
  }];
}

function activityStatus(status: string, isDirty: boolean): ActivityStatus {
  if (status === "committed") return "Committed";
  if (status === "cleanup_needed") return "Cleanup Needed";
  if (status === "ready_to_commit") return "Draft";
  return isDirty ? "Reviewing" : "Draft";
}

function buildActivitySession(session: ReviewSessionDetails): ActivitySessionContext {
  return {
    id: session.id,
    title: session.title,
    branch: session.currentSnapshot.branch,
    baseCommit: session.baseCommit,
    currentHead: session.currentSnapshot.headCommit,
    capturedAt: formatEpoch(session.currentSnapshot.capturedAt),
    reviewFileCount: session.reviewFiles.length,
    turnCount: session.turns?.length ?? 0,
  };
}

function riskLabel(level: ReviewSession["riskAssessment"]["level"]): string {
  return level === "high" ? v2CopyEn.models.v2.riskHigh : level === "medium" ? v2CopyEn.models.v2.riskMedium : v2CopyEn.models.v2.riskLow;
}

function formatEpoch(value?: string): string {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toLocaleTimeString() : v2CopyEn.models.v2.notCaptured;
}

function isTaskFile(path: string): boolean {
  return path.startsWith("src/") || path.startsWith("src-tauri/") || path.startsWith("tests/");
}

function isRelatedFile(path: string): boolean {
  return path.includes("schema") || path.includes("api") || path.endsWith(".toml") || path.endsWith(".json");
}

function isDebugFile(path: string): boolean {
  return path.toLowerCase().includes("debug") || path.endsWith(".log");
}

function isTempFile(path: string): boolean {
  const normalized = path.toLowerCase();
  return normalized.includes("tmp/") || normalized.includes("temp") || normalized.includes("target/");
}
