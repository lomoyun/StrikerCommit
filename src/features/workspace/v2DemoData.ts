import type { CleanupSuggestion, CommitSuggestion, FileChange, GitVisualization, RepositoryStatus, SummaryResult } from "../../types/contracts";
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

const demoGitVisualization: GitVisualization = {
  repositoryPath: demoRepositoryStatus.path,
  currentBranch: "main",
  headCommit: "a1b2c3d",
  upstreamBranch: "origin/main",
  ahead: 1,
  behind: 0,
  isDirty: true,
  branches: [
    branch("main", "a1b2c3d", true, false, "origin/main", 0),
    branch("feature/task-detail", "b2c3d4e", false, false, undefined, 1),
    branch("origin/main", "c3d4e5f", false, true, undefined, 2),
  ],
  warnings: [],
  recentCommits: [
    commit("a1b2c3d4", "a1b2c3d", ["b2c3d4e5"], "fix(task): resolve async task detail loading", ["HEAD", "main"], ["main"], 0),
    commit("b2c3d4e5", "b2c3d4e", ["c3d4e5f6"], "test(task): cover attachment serialization", ["feature/task-detail"], ["feature/task-detail"], 1),
    commit("c3d4e5f6", "c3d4e5f", [], "refactor(api): simplify task response schema", ["origin/main"], ["origin/main"], 2),
  ],
  lanes: [
    lane("task", "Task Files", "task", demoRepositoryStatus.changes.slice(0, 4)),
    lane("related", "Related Files", "related", []),
    lane("debug", "Debug / Logs", "debug", demoRepositoryStatus.changes.slice(4, 5)),
    lane("temp", "Temp / Build", "temp", demoRepositoryStatus.changes.slice(5, 6)),
    lane("untracked", "Untracked", "untracked", demoRepositoryStatus.changes.slice(6)),
  ],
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
  gitVisualization: demoGitVisualization,
  activities: [
    { id: "1", title: "Fix AsyncSession Loading", status: "Reviewing", source: "codex", time: "Today 16:02", branch: "main", headCommit: "a1b2c3d", fileCount: 7, turnCount: 3, additions: 248, deletions: 63, taskGroup: { id: "task-oring", title: "O-Ring Platform polish" } },
    { id: "2", title: "Add O-Ring Order Field", status: "Committed", source: "manual", time: "Today 13:40", branch: "main", headCommit: "b2c3d4e", fileCount: 3, turnCount: 2, additions: 56, deletions: 4, taskGroup: { id: "task-oring", title: "O-Ring Platform polish" } },
    { id: "3", title: "Refactor Selection Flow", status: "Risk Medium", source: "codex", time: "Yesterday", branch: "feature/review", headCommit: "c3d4e5f", fileCount: 12, turnCount: 4, additions: 391, deletions: 122 },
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

function lane(id: GitVisualization["lanes"][number]["id"], title: string, kind: GitVisualization["lanes"][number]["kind"], files: FileChange[]) {
  const visualFiles = files.map((item) => ({
    ...item,
    indexState: item.status === "untracked" ? "untracked" : "clean",
    worktreeState: item.status,
    laneId: id,
  }));

  return {
    id,
    title,
    kind,
    fileCount: visualFiles.length,
    additions: visualFiles.reduce((total, item) => total + item.additions, 0),
    deletions: visualFiles.reduce((total, item) => total + item.deletions, 0),
    files: visualFiles,
  };
}

function branch(name: string, shortCommit: string, isCurrent: boolean, isRemote: boolean, upstream: string | undefined, colorIndex: number) {
  return { name, shortCommit, isCurrent, isRemote, upstream, colorIndex };
}

function commit(hash: string, shortHash: string, parentHashes: string[], subject: string, refs: string[], branchRefs: string[], colorIndex: number) {
  return {
    hash,
    shortHash,
    parentHashes,
    subject,
    author: "ADW",
    timestamp: "1765321200",
    refs,
    branchRefs,
    colorIndex,
    isHead: refs.includes("HEAD"),
  };
}
