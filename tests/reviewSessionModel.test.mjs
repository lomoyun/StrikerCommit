import assert from "node:assert/strict";
import { assessRisk, buildCommitPlan, buildReviewFile, buildReviewSession } from "../.tmp/review-session-test/src/features/workspace/reviewSessionModel.js";
import { buildLiveV2Data } from "../.tmp/review-session-test/src/features/workspace/v2Model.js";

run("classifies review files and assigns safe default decisions", () => {
  const cleanup = [cleanupItem("tmp/result.json", "delete")];

  assert.equal(buildReviewFile(file("src/service.ts", "modified"), cleanup).group, "task");
  assert.equal(buildReviewFile(file("src/api/task.ts", "modified"), cleanup).group, "related");
  assert.equal(buildReviewFile(file("debug/session.log", "untracked"), cleanup).decision, "exclude_from_commit");
  assert.equal(buildReviewFile(file("tmp/result.json", "untracked"), cleanup).decision, "delete_candidate");
});

run("builds deterministic risk assessment from git facts", () => {
  const status = repositoryStatus([
    file("src/main.ts", "modified", 20, 5),
    file("src-tauri/src/lib.rs", "modified", 8, 2),
    file("vite.config.ts", "modified", 4, 1),
  ]);
  const reviewFiles = status.changes.map((change) => buildReviewFile(change, []));

  const risk = assessRisk(status, reviewFiles, [], []);

  assert.equal(risk.level, "medium");
  assert.deepEqual(risk.reasons.map((reason) => reason.type), ["config_change", "backend_frontend_crossing", "test_missing"]);
});

run("excludes cleanup candidates from commit plan", () => {
  const cleanup = [cleanupItem("tmp/result.json", "delete")];
  const reviewFiles = [
    buildReviewFile(file("src/service.ts", "modified"), cleanup),
    buildReviewFile(file("tmp/result.json", "untracked"), cleanup),
  ];
  const risk = assessRisk(repositoryStatus(reviewFiles), reviewFiles, cleanup, []);

  const plan = buildCommitPlan(reviewFiles, risk, input(reviewFiles, cleanup));

  assert.deepEqual(plan.recommendedFiles, ["src/service.ts"]);
  assert.deepEqual(plan.excludedFiles, ["tmp/result.json"]);
  assert.equal(plan.checklist.find((check) => check.label === "Cleanup reviewed")?.status, "warning");
});

run("builds a review session from existing workspace data", () => {
  const cleanup = [cleanupItem("debug/session.log", "review")];
  const session = buildReviewSession(input([
    file("src/service.ts", "modified", 30, 8),
    file("tests/service.test.ts", "added", 20, 0),
    file("debug/session.log", "untracked", 0, 0),
  ], cleanup));

  assert.equal(session.agentSession.branchAtStart, "main");
  assert.equal(session.currentSnapshot.changedFiles.length, 3);
  assert.equal(session.reviewFiles.find((item) => item.path === "debug/session.log")?.decision, "exclude_from_commit");
  assert.deepEqual(session.commitPlan.excludedFiles, ["debug/session.log"]);
});

run("restores review workspace from selected persisted activity", () => {
  const liveStatus = repositoryStatus([file("src/live.ts", "modified", 9, 1)]);
  const selected = reviewSessionDetails([
    file("src/session.ts", "modified", 12, 2),
    file("debug/session.log", "untracked", 0, 0),
  ]);

  const data = buildLiveV2Data({
    repositoryPath: "E:/repo",
    repositoryStatus: liveStatus,
    selectedDiff: { path: "src/live.ts", kind: "text", hunks: [{ header: "@@", lines: ["+live"] }] },
    selectedTask: null,
    reviewSessions: [],
    selectedReviewSession: selected,
    summary: null,
    cleanup: [],
    commit: null,
  });

  assert.ok(data);
  assert.deepEqual(data.repositoryStatus.changes.map((change) => change.path), ["src/session.ts", "debug/session.log"]);
  assert.equal(data.selectedDiff, null);
  assert.equal(data.reviewSession.id, "review-1");
  assert.equal(data.reviewSession.agentSession.agentName, "Manual");
  assert.equal(data.reviewSession.reviewFiles.find((item) => item.path === "debug/session.log")?.decision, "exclude_from_commit");
  assert.deepEqual(data.reviewSession.commitPlan.excludedFiles, ["debug/session.log"]);
});

function input(changes, cleanup = []) {
  return {
    repositoryPath: "E:/repo",
    repositoryStatus: repositoryStatus(changes),
    selectedTask: null,
    summary: null,
    cleanup,
    commit: { type: "fix", message: "fix(task): update service", splitSuggestions: [], confidence: 0.8, warnings: [] },
  };
}

function repositoryStatus(changes) {
  return {
    path: "E:/repo",
    branch: "main",
    head: "abc123",
    isDirty: changes.length > 0,
    scanStartedAt: "1765321200",
    scanDurationMs: 10,
    changes,
    warnings: [],
  };
}

function file(path, status, additions = 1, deletions = 0) {
  return { path, status, additions, deletions, isBinary: false };
}

function cleanupItem(path, action) {
  return { path, action, category: "temp", reason: "test cleanup", requiresConfirmation: action === "delete" };
}

function reviewSessionDetails(changes) {
  const snapshot = {
    id: "snapshot-1",
    repositoryPath: "E:/repo",
    branch: "main",
    headCommit: "def456",
    isDirty: changes.length > 0,
    changedFiles: changes,
    capturedAt: "1765321300",
  };
  return {
    id: "review-1",
    status: "reviewing",
    createdAt: "1765321200",
    updatedAt: "1765321300",
    agentSessionId: "agent-1",
    title: "Manual review",
    prompt: "Capture agent changes",
    agentName: "Manual",
    agentSource: "manual",
    repositoryPath: "E:/repo",
    branchAtStart: "main",
    baseCommit: "abc123",
    agentStatus: "running",
    startedAt: "1765321200",
    beforeSnapshot: { ...snapshot, id: "snapshot-0", headCommit: "abc123", changedFiles: [] },
    currentSnapshot: snapshot,
    reviewFiles: changes.map((change) => ({
      path: change.path,
      status: change.status,
      groupName: "task",
      role: "core_change",
      decision: change.path.endsWith(".log") ? "exclude_from_commit" : "keep",
      updatedAt: "1765321300",
    })),
  };
}

function run(name, assertion) {
  assertion();
  console.log(`ok - ${name}`);
}
