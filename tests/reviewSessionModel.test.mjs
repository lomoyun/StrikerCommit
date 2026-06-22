import assert from "node:assert/strict";
import { assessRisk, buildCommitPlan, buildReviewFile, buildReviewSession } from "../.tmp/review-session-test/src/features/workspace/reviewSessionModel.js";
import { usefulDroppedPaths } from "../.tmp/review-session-test/src/features/workspace/projectDropModel.js";
import { canRequestProgressiveResource, diffSnapshotForPath, isStalePreloadGeneration, mergeTurnDetail, nextPreloadTurnId, preloadContextKey, preloadEligibleFiles, progressiveLoadState, pruneRecordByLimit, reviewSessionFileDiffKey, reviewSessionInsightScopeKey, reviewSessionTurnKey } from "../.tmp/review-session-test/src/features/workspace/progressiveLoadingModel.js";
import { diffForScope, diffSnapshotWarning, skippedDiffSnapshotMessage, visibleDiffSnapshotWarning } from "../.tmp/review-session-test/src/features/workspace/scopedDiffModel.js";
import { buildTurnEventGroups, eventsForTurn } from "../.tmp/review-session-test/src/features/workspace/turnEventModel.js";
import { buildTurnScopeSummary, pathsForTurn, scopedCleanup, scopedCommitCounts, scopedRisk } from "../.tmp/review-session-test/src/features/workspace/turnScopeModel.js";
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

run("scopes turn cleanup risk and commit counts to selected files", () => {
  const cleanup = [cleanupItem("tmp/result.json", "delete"), cleanupItem("debug/session.log", "review")];
  const files = [
    buildReviewFile(file("src/service.ts", "modified", 8, 2), cleanup),
    buildReviewFile(file("tmp/result.json", "untracked", 0, 0), cleanup),
    buildReviewFile(file("debug/session.log", "untracked", 0, 0), cleanup),
  ];
  const risk = assessRisk(repositoryStatus(files), files, cleanup, []);
  const plan = buildCommitPlan(files, risk, input(files, cleanup));
  const turn = sessionTurn("turn-1", [files[1]]);

  assert.deepEqual(pathsForTurn(turn), ["tmp/result.json"]);
  assert.deepEqual(scopedCleanup(cleanup, pathsForTurn(turn)).map((item) => item.path), ["tmp/result.json"]);
  assert.deepEqual(scopedCommitCounts(plan, pathsForTurn(turn)), { included: 0, excluded: 1 });

  const scoped = scopedRisk(risk, pathsForTurn(turn));
  assert.ok(scoped.reasons.every((reason) => reason.relatedFiles.includes("tmp/result.json")));

  const summary = buildTurnScopeSummary({ cleanup, commitPlan: plan, reviewFiles: [files[1]], riskAssessment: risk, turn });
  assert.equal(summary.fileCount, 1);
  assert.equal(summary.cleanupCount, 1);
  assert.equal(summary.excludedCount, 1);
  assert.equal(turn.analysisSnapshot.commitMessage, "chore(session): review turn changes");
});

run("hides selected diff when it is outside the turn scope", () => {
  const scopedFiles = [buildReviewFile(file("src/scoped.ts", "modified"), [])];
  const scopedDiff = diff("src/scoped.ts");
  const outsideDiff = diff("src/outside.ts");

  assert.equal(diffForScope(scopedDiff, scopedFiles), scopedDiff);
  assert.equal(diffForScope(outsideDiff, scopedFiles), null);
});

run("prefers persisted turn diff snapshot over current selected diff", () => {
  const current = diff("src/scoped.ts", "+current");
  const snapshot = diff("src/scoped.ts", "+captured");
  const scopedFiles = [buildReviewFile(file("src/scoped.ts", "modified"), [])];
  const turn = sessionTurn("turn-snapshot", [scopedFiles[0]], snapshot);

  assert.equal(diffForScope(current, scopedFiles, turn), snapshot);
  assert.equal(diffSnapshotWarning(turn, "src/scoped.ts"), "captured at session time");
});

run("hides skipped snapshot warning when on-demand diff is loaded", () => {
  const scopedFiles = [buildReviewFile(file("src/large.ts", "modified"), [])];
  const turn = sessionTurn("turn-large", [scopedFiles[0]]);
  const warning = "Diff snapshot skipped because this turn changed too many files";
  turn.changedFiles[0].diffSnapshot = {
    source: "skippedTooManyFiles",
    capturedAt: "1765321200",
    warning,
  };

  assert.equal(visibleDiffSnapshotWarning(turn, "src/large.ts"), skippedDiffSnapshotMessage);
  assert.equal(visibleDiffSnapshotWarning(turn, "src/large.ts", diff("src/large.ts")), undefined);
});

run("keeps only useful absolute project drop paths", () => {
  assert.deepEqual(usefulDroppedPaths([
    { path: "E:\\projects\\StrikerCommit" },
    { path: "/Users/dev/project" },
    { path: "\\\\server\\share\\project" },
    { path: "relative/project" },
    {},
  ]), [
    "E:\\projects\\StrikerCommit",
    "/Users/dev/project",
    "\\\\server\\share\\project",
  ]);
});

run("builds stable progressive loading cache keys", () => {
  assert.equal(reviewSessionTurnKey("session-1", "turn-1"), "session-1:turn-1");
  assert.equal(reviewSessionFileDiffKey("session-1", "src/app.ts"), "session-1:session:src/app.ts");
  assert.equal(reviewSessionFileDiffKey("session-1", "src/app.ts", "turn-1"), "session-1:turn-1:src/app.ts");
  assert.equal(
    reviewSessionInsightScopeKey({ kind: "file", sessionId: "session-1", turnId: "turn-1", filePath: "src/app.ts" }),
    "file:session-1:turn-1:src/app.ts",
  );
  assert.equal(reviewSessionInsightScopeKey({ kind: "workingTree" }), "workingTree:working-tree:all-turns:all-files");
});

run("selects the next preload turn without treating the synthetic all scope as a turn", () => {
  const turns = [
    sessionTurn("all", []),
    sessionTurn("turn-1", []),
    sessionTurn("turn-2", []),
  ];

  assert.equal(nextPreloadTurnId(turns, "all"), "turn-1");
  assert.equal(nextPreloadTurnId(turns, "turn-1"), "turn-2");
  assert.equal(nextPreloadTurnId(turns, "turn-2"), undefined);
  assert.equal(nextPreloadTurnId(turns, "missing"), "turn-1");
});

run("derives progressive load state for foreground background cache errors and skipped snapshots", () => {
  const turn = sessionTurn("turn-large", [buildReviewFile(file("src/large.ts", "modified"), [])]);
  turn.changedFiles[0].diffSnapshot = {
    source: "skippedTooManyFiles",
    capturedAt: "1765321200",
    warning: "Diff snapshot skipped because this turn changed too many files",
  };

  assert.deepEqual(progressiveLoadState({ status: "idle" }), { kind: "idle", retryable: false, source: "none" });
  assert.deepEqual(progressiveLoadState({ status: "loading" }), { kind: "loading", retryable: false, source: "foreground" });
  assert.deepEqual(progressiveLoadState({ background: true, status: "loading" }), { kind: "backgroundLoading", retryable: false, source: "background" });
  assert.deepEqual(progressiveLoadState({ payload: diff("src/large.ts"), status: "loading" }), { kind: "success", retryable: false, source: "cache" });
  assert.deepEqual(progressiveLoadState({ error: { code: "DiffFailed", message: "failed", recoverable: false } }), {
    error: { code: "DiffFailed", message: "failed", recoverable: false },
    kind: "error",
    retryable: false,
    source: "foreground",
  });
  assert.deepEqual(progressiveLoadState({ snapshot: diffSnapshotForPath(turn, "src/large.ts") }), { kind: "skipped", retryable: true, source: "snapshot" });
});

run("allows progressive resource requests only for idle or retryable failed states", () => {
  assert.equal(canRequestProgressiveResource(undefined), true);
  assert.equal(canRequestProgressiveResource("idle"), true);
  assert.equal(canRequestProgressiveResource("error"), true);
  assert.equal(canRequestProgressiveResource("loading"), false);
  assert.equal(canRequestProgressiveResource("success"), false);
});

run("merges selected turn detail without replacing unrelated turn shells", () => {
  const first = sessionTurn("turn-1", []);
  const second = sessionTurn("turn-2", []);
  const detail = { ...second, commands: [{ command: "npm test", status: "success" }] };

  const merged = mergeTurnDetail([first, second], detail);

  assert.equal(merged[0], first);
  assert.equal(merged[1], detail);
});

run("builds preload context keys and rejects stale preload generations", () => {
  assert.equal(preloadContextKey({ reviewSessionId: "session-1" }), "session-1:all:none");
  assert.equal(
    preloadContextKey({ reviewSessionId: "session-1", selectedFilePath: "src/app.ts", selectedTurnId: "turn-2" }),
    "session-1:turn-2:src/app.ts",
  );
  assert.equal(isStalePreloadGeneration(2, 2), false);
  assert.equal(isStalePreloadGeneration(1, 2), true);
});

run("selects only eligible high-value files for background preload", () => {
  const candidates = [
    preloadFile("src/core.ts", "modified", 12, 3, "task", "core_change"),
    preloadFile("src/large.ts", "modified", 300, 160, "task", "core_change"),
    preloadFile("debug/output.log", "modified", 1, 1, "debug", "unknown"),
    preloadFile("src/generated.ts", "modified", 1, 1, "task", "generated"),
    preloadFile("assets/image.png", "modified", 1, 1, "task", "core_change", true),
    preloadFile("tmp/result.json", "untracked", 0, 0, "temp", "unknown"),
    preloadFile("src/related.ts", "modified", 2, 1, "related", "unknown"),
  ];

  assert.deepEqual(preloadEligibleFiles(candidates, "src/core.ts"), ["src/related.ts"]);
  assert.deepEqual(preloadEligibleFiles(candidates, null), ["src/core.ts", "src/related.ts"]);
});

run("prunes keyed records while preserving protected cache entries", () => {
  const pruned = pruneRecordByLimit({ a: 1, b: 2, c: 3, d: 4 }, 2, ["b"]);

  assert.deepEqual(pruned, { d: 4, b: 2 });
});

run("groups structured turn events for prompt trace", () => {
  const turn = sessionTurn("turn-events", []);
  turn.events = [
    event("contextInjection", "AGENTS.md instructions"),
    event("userInput", "fix the loading issue"),
    event("agentMessage", "I will inspect the loader"),
    event("toolCall", "rg loading src"),
  ];
  turn.eventCounts = emptyEventCounts({ contextInjection: 1, userInput: 1, agentMessage: 1, toolCall: 1 });

  const groups = buildTurnEventGroups(turn);

  assert.deepEqual(groups.map((group) => group.id), ["userInput", "contextInjection", "agentMessage", "toolCall"]);
  assert.equal(groups.find((group) => group.id === "contextInjection")?.defaultOpen, false);
  assert.equal(groups.find((group) => group.id === "userInput")?.defaultOpen, true);
});

run("falls back to legacy transcript when structured events are unavailable", () => {
  const turn = sessionTurn("turn-legacy", []);
  turn.events = [];

  assert.deepEqual(eventsForTurn(turn).map((item) => item.kind), ["userInput"]);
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

function preloadFile(path, status, additions, deletions, group, role, isBinary = false) {
  return { path, status, additions, deletions, group, role, isBinary };
}

function cleanupItem(path, action) {
  return { path, action, category: "temp", reason: "test cleanup", requiresConfirmation: action === "delete" };
}

function diff(path, line = "+change") {
  return { path, kind: "text", hunks: [{ header: "@@", lines: [line] }] };
}

function event(kind, excerpt) {
  return { kind, source: "fixture", title: kind, summary: excerpt, excerpt, redacted: false };
}

function sessionTurn(id, changedFiles, snapshot) {
  return {
    id,
    sessionId: "review-1",
    index: 1,
    userMessageSummary: "clean temp file",
    assistantMessageSummary: "marked temp file for cleanup",
    startedAt: "1765321200",
    commands: [{ command: "git status", status: "success" }],
    changedFiles: changedFiles.map((change) => ({
      path: change.path,
      status: change.status,
      additions: change.additions,
      deletions: change.deletions,
      reason: "test",
      diffSnapshot: snapshot ? { source: "workingTreeAtCapture", capturedAt: "1765321200", diff: snapshot, warning: "captured at session time" } : undefined,
    })),
    transcript: [{ role: "user", summary: "clean temp", excerpt: "clean temp file", redacted: false }],
    events: [{ kind: "userInput", source: "fixture", title: "User input", summary: "clean temp", excerpt: "clean temp file", redacted: false }],
    eventCounts: emptyEventCounts({ userInput: 1 }),
    analysisSnapshot: {
      source: "localRules",
      generatedAt: "1765321200",
      riskScore: 20,
      riskReasons: ["Temporary file"],
      suggestedVerification: ["Review scoped diff"],
      commitType: "chore",
      commitMessage: "chore(session): review turn changes",
      includedFiles: changedFiles.map((change) => change.path),
      excludedFiles: [],
      warnings: [],
    },
    status: "edited",
  };
}

function emptyEventCounts(overrides = {}) {
  return {
    userInput: 0,
    contextInjection: 0,
    systemPrompt: 0,
    developerPrompt: 0,
    agentMessage: 0,
    toolCall: 0,
    toolResult: 0,
    reasoningSummary: 0,
    rawTranscript: 0,
    ...overrides,
  };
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
