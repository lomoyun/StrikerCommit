import type { CleanupSuggestion, CommitSuggestion, FileChange, RepositoryStatus, SummaryResult } from "../../types/contracts";
import type { ReviewContext, V2Data } from "./v2Model";
import { groupReviewFiles } from "./v2Model";
import { buildReviewSession } from "./reviewSessionModel";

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
  fileGroups: groupReviewFiles(demoRepositoryStatus.changes),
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

function file(path: string, status: FileChange["status"], additions: number, deletions: number): FileChange {
  return { path, status, additions, deletions, isBinary: false };
}
