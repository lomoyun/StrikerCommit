import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { buildLiveV2Data } from "../.tmp/review-session-test/src/features/workspace/v2Model.js";
import { diffForScope } from "../.tmp/review-session-test/src/features/workspace/scopedDiffModel.js";
import { nextPreloadTurnId, reviewSessionFileDiffKey, reviewSessionInsightScopeKey, reviewSessionTurnKey } from "../.tmp/review-session-test/src/features/workspace/progressiveLoadingModel.js";

const scenario = buildLargeScenario();

const liveBuild = measure("buildLiveV2Data large session", () => buildLiveV2Data({
  cleanup: scenario.cleanup,
  commit: scenario.commit,
  repositoryPath: scenario.repositoryPath,
  repositoryStatus: scenario.repositoryStatus,
  selectedDiff: scenario.selectedDiff,
  selectedReviewSession: scenario.selectedReviewSession,
  selectedReviewSessionId: scenario.selectedReviewSession.id,
  reviewSessions: scenario.reviewSessions,
  selectedTask: null,
  summary: scenario.summary,
}));

assert.ok(liveBuild.result, "large live data should build");
assert.equal(liveBuild.result.activities.length, 100);
assert.equal(liveBuild.result.reviewSession.turns.length, 100);
assert.equal(liveBuild.result.reviewSession.reviewFiles.length, 500);
assert.ok(liveBuild.durationMs < 500, `large live data build took ${liveBuild.durationMs.toFixed(2)}ms`);

const scope = measure("scoped diff lookup", () => diffForScope(
  scenario.selectedDiff,
  liveBuild.result.reviewSession.reviewFiles,
  liveBuild.result.reviewSession.turns[50],
  "src/module-250/file-250.ts",
));
assert.equal(scope.result?.path, "src/module-250/file-250.ts");
assert.ok(scope.durationMs < 50, `scoped diff lookup took ${scope.durationMs.toFixed(2)}ms`);

const keyBuild = measure("progressive cache key generation", () => {
  const keys = [];
  for (let index = 0; index < 500; index += 1) {
    keys.push(reviewSessionFileDiffKey("review-large", `src/module-${index}/file-${index}.ts`, `turn-${index % 100}`));
    keys.push(reviewSessionTurnKey("review-large", `turn-${index % 100}`));
    keys.push(reviewSessionInsightScopeKey({ kind: "file", sessionId: "review-large", turnId: `turn-${index % 100}`, filePath: `src/module-${index}/file-${index}.ts` }));
  }
  return keys;
});
assert.equal(keyBuild.result.length, 1500);
assert.ok(keyBuild.durationMs < 50, `cache key generation took ${keyBuild.durationMs.toFixed(2)}ms`);

const nextTurn = measure("next preload turn selection", () => nextPreloadTurnId(liveBuild.result.reviewSession.turns, "turn-50"));
assert.equal(nextTurn.result, "turn-51");
assert.ok(nextTurn.durationMs < 20, `next turn selection took ${nextTurn.durationMs.toFixed(2)}ms`);

console.log(`ok - large session build ${liveBuild.durationMs.toFixed(2)}ms`);
console.log(`ok - scoped diff lookup ${scope.durationMs.toFixed(2)}ms`);
console.log(`ok - progressive cache keys ${keyBuild.durationMs.toFixed(2)}ms`);
console.log(`ok - next preload turn ${nextTurn.durationMs.toFixed(2)}ms`);

function measure(name, fn) {
  const started = performance.now();
  const result = fn();
  const durationMs = performance.now() - started;
  return { durationMs, name, result };
}

function buildLargeScenario() {
  const repositoryPath = "E:/perf/large-session";
  const files = Array.from({ length: 500 }, (_, index) => file(index));
  const snapshot = {
    id: "snapshot-current",
    repositoryPath,
    branch: "feature/progressive-loading",
    headCommit: "abc1234",
    isDirty: true,
    changedFiles: files,
    capturedAt: "1766040000",
  };
  const selectedReviewSession = {
    id: "review-large",
    status: "reviewing",
    createdAt: "1766030000",
    updatedAt: "1766040000",
    agentSessionId: "agent-large",
    title: "Large Progressive Loading Session",
    prompt: "Investigate progressive loading ".repeat(400),
    agentName: "Codex",
    agentSource: "codex",
    repositoryPath,
    branchAtStart: "feature/progressive-loading",
    baseCommit: "base123",
    agentStatus: "running",
    startedAt: "1766030000",
    beforeSnapshot: { ...snapshot, id: "snapshot-before", changedFiles: [], isDirty: false, headCommit: "base123" },
    currentSnapshot: snapshot,
    reviewFiles: files.map((change) => ({
      path: change.path,
      status: change.status,
      groupName: "task",
      role: change.path.includes("tests/") ? "test" : "core_change",
      decision: "keep",
      updatedAt: "1766040000",
    })),
    turns: Array.from({ length: 100 }, (_, index) => turn(index, files)),
  };

  return {
    cleanup: [
      { path: "tmp/generated-10.json", action: "delete", category: "temp", reason: "large scenario temp file", requiresConfirmation: true },
    ],
    commit: { type: "feat", message: "feat(session): validate progressive loading", splitSuggestions: [], confidence: 0.8, warnings: [] },
    repositoryPath,
    repositoryStatus: {
      path: repositoryPath,
      branch: "feature/progressive-loading",
      head: "abc1234",
      isDirty: true,
      scanStartedAt: "1766040000",
      scanDurationMs: 120,
      changes: files,
      warnings: [],
    },
    reviewSessions: Array.from({ length: 100 }, (_, index) => sessionSummary(index)),
    selectedDiff: {
      path: "src/module-250/file-250.ts",
      kind: "text",
      hunks: [{ header: "@@ large diff @@", lines: Array.from({ length: 200 }, (_, index) => (index % 2 ? `+ line ${index}` : `- line ${index}`)) }],
      warning: "large diff fixture",
    },
    selectedReviewSession,
    summary: {
      mode: "rules",
      mainChanges: ["Large progressive loading fixture"],
      possibleImpact: ["Session", "Turn", "Diff"],
      suggestedVerification: ["Run progressive loading perf"],
      warnings: [],
    },
  };
}

function file(index) {
  const status = index % 17 === 0 ? "deleted" : index % 11 === 0 ? "untracked" : index % 5 === 0 ? "added" : "modified";
  const prefix = index % 7 === 0 ? "tests" : index % 13 === 0 ? "tmp" : "src";
  return {
    path: `${prefix}/module-${index}/file-${index}.${prefix === "tmp" ? "json" : "ts"}`,
    status,
    isBinary: false,
    additions: status === "deleted" ? 0 : (index % 40) + 1,
    deletions: status === "added" || status === "untracked" ? 0 : index % 20,
  };
}

function sessionSummary(index) {
  return {
    id: `review-${index}`,
    title: `Review Session ${index}`,
    status: index % 4 === 0 ? "committed" : "reviewing",
    agentName: "Codex",
    agentSource: index % 3 === 0 ? "manual" : "codex",
    repositoryPath: "E:/perf/large-session",
    branch: "feature/progressive-loading",
    headCommit: `abc${index}`,
    isDirty: index % 4 !== 0,
    fileCount: 500,
    additions: 1200 + index,
    deletions: 300 + index,
    turnCount: 100,
    updatedAt: String(1766040000 + index),
  };
}

function turn(index, files) {
  const changedFiles = files.slice(index * 5, index * 5 + 5).map((change) => ({
    path: change.path,
    status: change.status,
    additions: change.additions,
    deletions: change.deletions,
    reason: `turn ${index} fixture`,
  }));
  return {
    id: `turn-${index}`,
    sessionId: "review-large",
    index: index + 1,
    userMessageSummary: `User request ${index}`,
    assistantMessageSummary: `Assistant result ${index}`,
    startedAt: String(1766030000 + index * 60),
    endedAt: String(1766030030 + index * 60),
    commands: [{ command: "npm run test:review-session", status: "success", outputSummary: "ok ".repeat(200) }],
    changedFiles,
    transcript: [
      { role: "user", summary: `user ${index}`, excerpt: "long user excerpt ".repeat(100), redacted: false },
      { role: "assistant", summary: `assistant ${index}`, excerpt: "long assistant excerpt ".repeat(100), redacted: true },
    ],
    events: [
      { kind: "userInput", source: "fixture", title: "User input", summary: `user ${index}`, excerpt: "long user excerpt ".repeat(100), redacted: false },
      { kind: "agentMessage", source: "fixture", title: "Agent message", summary: `assistant ${index}`, excerpt: "long assistant excerpt ".repeat(100), redacted: true },
    ],
    eventCounts: emptyEventCounts({ userInput: 1, agentMessage: 1 }),
    analysisSnapshot: {
      source: "localRules",
      generatedAt: String(1766030030 + index * 60),
      riskScore: index % 80,
      riskReasons: ["Large fixture risk"],
      suggestedVerification: ["Run focused tests"],
      commitType: "feat",
      commitMessage: "feat(session): validate progressive loading",
      includedFiles: changedFiles.map((change) => change.path),
      excludedFiles: [],
      warnings: [],
    },
    status: index % 10 === 0 ? "tested" : "edited",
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
