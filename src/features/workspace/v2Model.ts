import type {
  CleanupSuggestion,
  CommitSuggestion,
  FileChange,
  FileDiff,
  RepositoryStatus,
  ReviewSessionDetails,
  ReviewSessionSummary,
  SummaryResult,
  Task,
} from "../../types/contracts";
import type { ReviewSession } from "../../types/reviewSession";
import { buildReviewSession } from "./reviewSessionModel";

export type ThemeMode = "dark" | "light";
export type ReviewDiffMode = "unified" | "sideBySide";
export type ActivityStatus = "Reviewing" | "Committed" | "Cleanup Needed" | "Risk Medium" | "Draft";
export type ReviewGroupId = "taskFiles" | "relatedFiles" | "debugFiles" | "tempFiles";

export interface ActivityCard {
  id: string;
  title: string;
  status: ActivityStatus;
  time: string;
  fileCount: number;
  additions: number;
  deletions: number;
}

export interface ActivitySessionContext {
  id: string;
  title: string;
  branch: string;
  baseCommit: string;
  currentHead: string;
  capturedAt: string;
  reviewFileCount: number;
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
  selectedDiff: FileDiff | null;
  selectedTask: Task | null;
  reviewSessions?: ReviewSessionSummary[];
  selectedReviewSession?: ReviewSessionDetails | null;
  summary: SummaryResult | null;
  cleanup: CleanupSuggestion[];
  commit: CommitSuggestion | null;
}): V2Data | null {
  if (!input.repositoryStatus) {
    return null;
  }

  const title = input.selectedTask?.title ?? "Current review";
  const activitySession = input.selectedReviewSession ? buildActivitySession(input.selectedReviewSession) : null;
  const reviewSession = buildReviewSession({
    cleanup: input.cleanup,
    commit: input.commit,
    repositoryPath: input.repositoryPath,
    repositoryStatus: input.repositoryStatus,
    selectedTask: input.selectedTask,
    summary: input.summary,
  });

  return {
    mode: "live",
    repositoryPath: input.repositoryPath,
    branch: input.repositoryStatus.branch,
    statusLabel: reviewSession.status,
    riskLabel: riskLabel(reviewSession.riskAssessment.level),
    repositoryStatus: input.repositoryStatus,
    activities: buildActivities(input.repositoryStatus, title, input.reviewSessions),
    selectedActivityId: input.selectedReviewSession?.id ?? input.reviewSessions?.[0]?.id ?? null,
    activitySession,
    review: {
      title: activitySession?.title ?? title,
      startedAt: formatEpoch(input.selectedReviewSession?.startedAt ?? input.selectedTask?.createdAt),
      endedAt: input.selectedTask?.archivedAt ? formatEpoch(input.selectedTask.archivedAt) : "In progress",
      agent: input.selectedReviewSession?.agentName ?? "ADW",
      duration: "Live session",
      prompt: input.summary?.mainChanges[0] ?? "No prompt captured yet",
      commands: ["git status", "git diff", "npm run lint", "npm run build"],
    },
    fileGroups: groupReviewFiles(input.repositoryStatus.changes),
    selectedDiff: input.selectedDiff,
    summary: input.summary,
    cleanup: input.cleanup,
    commit: input.commit,
    reviewSession,
  };
}

const demoRepositoryStatus: RepositoryStatus = {
  path: "E:\\projects\\O-Ring Platform",
  branch: "main",
  head: "a1b2c3d",
  isDirty: true,
  scanStartedAt: "1765321200",
  scanDurationMs: 186,
  warnings: [],
  changes: [
    file("src/services/task_service.py", "modified", 124, 32),
    file("src/api/task.py", "modified", 58, 12),
    file("src/schema/task.py", "modified", 36, 8),
    file("tests/test_task_detail.py", "added", 30, 0),
    file("debug/debug_task.py", "untracked", 12, 0),
    file("tmp/temp_result.json", "untracked", 0, 0),
    file("logs/debug.log", "untracked", 0, 0),
  ],
};

const demoSummary: SummaryResult = {
  mode: "rules",
  mainChanges: ["Explicitly loads task result and attachments before serializing response."],
  possibleImpact: ["Task Detail API", "Task List API", "WebSocket Log Stream"],
  suggestedVerification: ["task_result empty", "attachments empty", "failed task status"],
  warnings: ["Demo Mode uses sample data."],
};

const demoCleanup: CleanupSuggestion[] = [
  { path: "debug/debug_task.py", category: "debug", action: "review", reason: "Debug helper should be reviewed", requiresConfirmation: false },
  { path: "tmp/temp_result.json", category: "temp", action: "delete", reason: "Temporary result file", requiresConfirmation: true },
];

const demoCommit: CommitSuggestion = {
  type: "fix",
  message: "fix(task): resolve async task detail loading issue",
  body: "Avoid implicit IO during task detail serialization.",
  splitSuggestions: ["Keep API and tests together", "Review debug files before staging"],
  confidence: 0.87,
  warnings: ["Suggested split is optional."],
};

const demoReview: ReviewContext = {
  title: "Fix AsyncSession Loading",
  startedAt: "15:20",
  endedAt: "16:02",
  agent: "Claude Code",
  duration: "42m",
  prompt: "Fix greenlet_spawn error in task detail endpoint",
  commands: ["uv run pytest", "git diff", "git status"],
};

export const demoV2Data: V2Data = {
  mode: "demo",
  repositoryPath: "E:\\projects\\O-Ring Platform",
  branch: "main",
  statusLabel: "Reviewing",
  riskLabel: "Risk: Medium",
  repositoryStatus: demoRepositoryStatus,
  activities: [
    { id: "1", title: "Fix AsyncSession Loading", status: "Reviewing", time: "Today 16:02", fileCount: 7, additions: 248, deletions: 63 },
    { id: "2", title: "Add O-Ring Order Field", status: "Committed", time: "Today 13:40", fileCount: 3, additions: 56, deletions: 4 },
    { id: "3", title: "Refactor Selection Flow", status: "Risk Medium", time: "Yesterday", fileCount: 12, additions: 391, deletions: 122 },
  ],
  selectedActivityId: "1",
  activitySession: null,
  review: demoReview,
  fileGroups: [],
  selectedDiff: {
    path: "src/services/task_service.py",
    kind: "text",
    warning: "Unified demo diff",
    hunks: [{ header: "@@ load task detail @@", lines: ["- result = task.result", "+ result = await load_task_result(task.id)", "+ attachments = await load_attachments(task.id)"] }],
  },
  summary: demoSummary,
  cleanup: demoCleanup,
  commit: demoCommit,
  reviewSession: buildReviewSession({
    cleanup: demoCleanup,
    commit: demoCommit,
    commands: demoReview.commands.map((command) => ({ command, status: "success" })),
    repositoryPath: demoRepositoryStatus.path,
    repositoryStatus: demoRepositoryStatus,
    selectedTask: null,
    summary: demoSummary,
  }),
};

demoV2Data.fileGroups = groupReviewFiles(demoV2Data.repositoryStatus.changes);

export function groupReviewFiles(changes: FileChange[]): ReviewGroup[] {
  const tempFiles = changes.filter((change) => isTempFile(change.path));
  const debugFiles = changes.filter((change) => !isTempFile(change.path) && isDebugFile(change.path));
  const relatedFiles = changes.filter((change) => !isTempFile(change.path) && !isDebugFile(change.path) && isRelatedFile(change.path));
  const taskFiles = changes.filter((change) => !isTempFile(change.path) && !isDebugFile(change.path) && !isRelatedFile(change.path) && isTaskFile(change.path));

  return [
    { id: "taskFiles", title: "Task Files", files: taskFiles },
    { id: "relatedFiles", title: "Related Files", files: relatedFiles },
    { id: "debugFiles", title: "Debug Files", files: debugFiles },
    { id: "tempFiles", title: "Temp Files", files: tempFiles },
  ] satisfies ReviewGroup[];
}

function buildActivities(status: RepositoryStatus, title: string, sessions: ReviewSessionSummary[] = []): ActivityCard[] {
  if (sessions.length) {
    return sessions.map((session) => ({
      id: session.id,
      title: session.title,
      status: activityStatus(session.status, session.isDirty),
      time: formatEpoch(session.updatedAt),
      fileCount: session.fileCount,
      additions: session.additions,
      deletions: session.deletions,
    }));
  }

  return [{
    id: "current",
    title,
    status: status.isDirty ? "Reviewing" : "Committed",
    time: "Now",
    fileCount: status.changes.length,
    additions: status.changes.reduce((total, change) => total + change.additions, 0),
    deletions: status.changes.reduce((total, change) => total + change.deletions, 0),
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
  };
}

function file(path: string, status: FileChange["status"], additions: number, deletions: number): FileChange {
  return { path, status, additions, deletions, isBinary: false };
}

function riskLabel(level: ReviewSession["riskAssessment"]["level"]): string {
  return level === "high" ? "Risk: High" : level === "medium" ? "Risk: Medium" : "Risk: Low";
}

function formatEpoch(value?: string): string {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toLocaleTimeString() : "Not captured";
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
