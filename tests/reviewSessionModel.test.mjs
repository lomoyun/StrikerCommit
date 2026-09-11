import assert from "node:assert/strict";
import { commitPlanInput } from "../.tmp/review-session-test/src/types/commitPlan.js";
import { applyCommitPlanAdjustments, buildCommitPlanDraft, commitPlanCommands, commitProposalCommands } from "../.tmp/review-session-test/src/features/workspace/commitProposalModel.js";
import { addContextPackItem, contextItemFromFile, contextItemFromHumanNote, contextItemFromTurn, contextItemFromTurnEvent, contextPackSummary, createContextPack, moveContextPackItem, recordContextItemFeedback, removeContextPackItem, seedPromptFromContextPack, serializeContextPackAsAgentsSnippet, serializeContextPackAsContext, stalenessForFiles } from "../.tmp/review-session-test/src/features/workspace/contextPackModel.js";
import { annotateCuratedTurn, createCuratedReviewView, curatedDisclosure, curatedDownstreamDisclosure, curatedReviewSummary, ensureCuratedReviewView, moveCuratedTurn, toggleCuratedTurn, visibleCuratedTurns } from "../.tmp/review-session-test/src/features/workspace/curatedReviewModel.js";
import { buildFactChainGraphView } from "../.tmp/review-session-test/src/features/workspace/factChainGraphPresenter.js";
import { buildFactChainGraph, classifyFactChainObject, evidenceEdgeStyle, factChainPersistenceBoundaries, factTargetToReviewContext } from "../.tmp/review-session-test/src/features/workspace/factChainModel.js";
import { buildBranchCycleModel } from "../.tmp/review-session-test/src/features/workspace/branchCycleModel.js";
import { buildBranchCycleDecisionModel } from "../.tmp/review-session-test/src/features/workspace/branchCycleDecisionModel.js";
import { gitBindingForSession } from "../.tmp/review-session-test/src/features/workspace/gitBindingModel.js";
import { buildLatestTurnUndoPlan, undoPlanCommandText } from "../.tmp/review-session-test/src/features/workspace/latestTurnUndoModel.js";
import { assessRisk, buildCommitPlan, buildReviewFile, buildReviewSession } from "../.tmp/review-session-test/src/features/workspace/reviewSessionModel.js";
import { usefulDroppedPaths } from "../.tmp/review-session-test/src/features/workspace/projectDropModel.js";
import { canRequestProgressiveResource, diffSnapshotForPath, isStalePreloadGeneration, mergeTurnDetail, nextPreloadTurnId, preloadContextKey, preloadEligibleFiles, progressiveLoadState, pruneRecordByLimit, reviewSessionFileDiffKey, reviewSessionInsightScopeKey, reviewSessionTurnKey } from "../.tmp/review-session-test/src/features/workspace/progressiveLoadingModel.js";
import { diffForScope, diffSnapshotWarning, displayLinesForDiff, skippedDiffSnapshotMessage, visibleDiffSnapshotWarning } from "../.tmp/review-session-test/src/features/workspace/scopedDiffModel.js";
import { decodeReviewContextSearch, encodeReviewContextSearch, sanitizeReviewContext, selectedTurnIdFromContext } from "../.tmp/review-session-test/src/features/workspace/reviewContextModel.js";
import { fileExtensionLabel, groupTurnFiles } from "../.tmp/review-session-test/src/features/workspace/turnFileGroupingModel.js";
import { buildTurnEventGroups, eventsForTurn } from "../.tmp/review-session-test/src/features/workspace/turnEventModel.js";
import { buildTurnScopeSummary, pathsForTurn, scopedCleanup, scopedCommitCounts, scopedRisk } from "../.tmp/review-session-test/src/features/workspace/turnScopeModel.js";
import { buildLiveV2Data, groupActivitiesByTask } from "../.tmp/review-session-test/src/features/workspace/v2Model.js";
import { deriveWorkspaceEntryState } from "../.tmp/review-session-test/src/features/workspace/workspaceEntryModel.js";
import { v2CopyEn } from "../.tmp/review-session-test/src/lib/i18n/v2CopyEn.js";
import { v2CopyZh } from "../.tmp/review-session-test/src/lib/i18n/v2CopyZh.js";

run("derives all six workspace entry states explicitly", () => {
  const liveData = liveV2Data([file("src/app.ts", "modified")]);
  const emptyData = liveV2Data([]);
  const base = workspaceEntryInput(liveData);

  assert.equal(deriveWorkspaceEntryState({ ...base, runtime: "browser-preview" }).kind, "demo");
  assert.equal(deriveWorkspaceEntryState({ ...base, demoRequested: true }).kind, "demo");
  assert.equal(deriveWorkspaceEntryState({ ...base, runtime: null }).kind, "loading");
  assert.equal(deriveWorkspaceEntryState({ ...base, repositoryPath: "" }).kind, "unselected");
  assert.equal(deriveWorkspaceEntryState({ ...base, repositoryStatus: "loading" }).kind, "loading");
  assert.equal(deriveWorkspaceEntryState({ ...base, liveData: emptyData }).kind, "empty");
  assert.equal(deriveWorkspaceEntryState(base).kind, "live");
});

run("keeps desktop repository failures out of demo mode", () => {
  const base = workspaceEntryInput(liveV2Data([file("src/app.ts", "modified")]));
  const state = deriveWorkspaceEntryState({
    ...base,
    repositoryError: { code: "RepositoryAccess", message: "not a git repository", recoverable: true },
    repositoryStatus: "error",
  });

  assert.equal(state.kind, "error");
  assert.equal(state.error.code, "RepositoryAccess");
});

run("groups sessions under optional tasks without requiring task ownership", () => {
  const groups = groupActivitiesByTask([
    activity("session-1", { id: "task-1", title: "Polish review" }),
    activity("session-2", { id: "task-1", title: "Polish review" }),
    activity("session-3"),
  ]);

  assert.deepEqual(groups.map((group) => [group.id, group.activities.length]), [["task-1", 2], ["unassigned", 1]]);
  assert.equal(groups[1].taskGroup, null);
});

run("keeps navigation ids stable while exposing the V2.1 product labels", () => {
  assert.deepEqual(v2CopyZh.workspace.nav, { tasks: "任务", overview: "概览", session: "审查", changes: "提交准备", agent: "智能体" });
  assert.deepEqual(v2CopyEn.workspace.nav, { tasks: "Tasks", overview: "Overview", session: "Review", changes: "Commit Prep", agent: "Agent" });
  assert.deepEqual(decodeReviewContextSearch("?view=agent"), { view: "agent" });
});

run("keeps zh and en dictionary key structures aligned", () => {
  assert.deepEqual(dictionaryKeys(v2CopyZh), dictionaryKeys(v2CopyEn));
});

run("builds the Overview cycle from branch through recorded and proposed commits", () => {
  const data = liveV2Data([file("src/app.ts", "modified")]);
  const draft = buildCommitPlanDraft({
    files: data.reviewSession.reviewFiles,
    riskAssessment: data.reviewSession.riskAssessment,
    turns: data.reviewSession.turns,
  });
  const model = buildBranchCycleModel({
    cycle: {
      branchName: "main", baseCommit: "base000", baseSource: "mergeBase", headCommit: "head000",
      isDirty: true, upstreamBranch: "origin/main", warnings: [],
      commits: [{
        hash: "head000", shortHash: "head000", parentHashes: ["base000"], subject: "recorded change",
        author: "Ada", timestamp: "1765321200", refs: ["HEAD"], branchRefs: ["main"], colorIndex: 0,
        isHead: true, changedFiles: ["src/app.ts"],
      }],
    },
    repositoryStatus: data.repositoryStatus,
    sessions: [], shellsById: {}, fallbackSession: data.reviewSession,
    proposals: draft.proposals, disclosure: "currentAndExceptions",
  });

  assert.deepEqual(model.graph.columns.map((column) => column.id), ["git", "session", "turn", "file", "commit"]);
  assert.ok(model.graph.nodes.some((node) => node.id === "commit:head000" && node.truthLayer === "fact"));
  assert.ok(model.graph.nodes.some((node) => node.kind === "commitProposal" && node.truthLayer === "proposal"));
  assert.equal(model.lifecycle[0].state, "complete");
  assert.ok(model.evidence.known > 0);
});

run("prioritizes deterministic branch-cycle decisions and honors acknowledgements", () => {
  const data = liveV2Data([file("src/app.ts", "modified"), file("notes/unowned.md", "untracked")]);
  data.reviewSession.riskAssessment.suggestedVerification = ["npm test"];
  const draft = buildCommitPlanDraft({
    files: data.reviewSession.reviewFiles.filter((item) => item.path !== "notes/unowned.md"),
    riskAssessment: data.reviewSession.riskAssessment,
    turns: data.reviewSession.turns,
  });
  const graph = buildBranchCycleModel({
    cycle: null, repositoryStatus: data.repositoryStatus, sessions: [], shellsById: {},
    fallbackSession: data.reviewSession, proposals: draft.proposals, disclosure: "currentAndExceptions",
  }).graph;
  const decision = buildBranchCycleDecisionModel({
    acknowledgedFindingIds: ["verification:missing"], commitDraft: draft, graph,
    repositoryStatus: data.repositoryStatus, reviewSession: data.reviewSession, sessions: [],
  });

  assert.equal(decision.findings.find((item) => item.id === "verification:missing")?.status, "acknowledged");
  assert.ok(decision.topFindings.some((item) => item.id === "unplanned:notes/unowned.md"));
  assert.equal(decision.readiness, "needsDecision");
});

run("does not invent missing verification after a successful test command", () => {
  const data = liveV2Data([file("src/app.ts", "modified")]);
  data.reviewSession.riskAssessment.suggestedVerification = ["npm test"];
  data.reviewSession.agentSession.commands = [{ command: "npm test", status: "success" }];
  const draft = buildCommitPlanDraft({
    files: data.reviewSession.reviewFiles, riskAssessment: data.reviewSession.riskAssessment, turns: data.reviewSession.turns,
  });
  const graph = buildBranchCycleModel({
    cycle: null, repositoryStatus: data.repositoryStatus, sessions: [], shellsById: {},
    fallbackSession: data.reviewSession, proposals: draft.proposals, disclosure: "currentAndExceptions",
  }).graph;
  const decision = buildBranchCycleDecisionModel({
    commitDraft: draft, graph, repositoryStatus: data.repositoryStatus, reviewSession: data.reviewSession, sessions: [],
  });

  assert.equal(decision.findings.some((item) => item.ruleId === "verificationMissing"), false);
});

run("turns a user attribution into assigned evidence without changing captured facts", () => {
  const data = liveV2Data([file("src/app.ts", "modified"), file("notes/unowned.md", "untracked")]);
  const summary = {
    id: "review-1", title: "Manual review", status: "reviewing", agentName: "Manual", agentSource: "manual",
    repositoryPath: "E:/repo", branch: "main", headCommit: "abc123", baseCommit: "base000", isDirty: true,
    fileCount: 1, additions: 1, deletions: 0, turnCount: 1, updatedAt: "1765321300",
  };
  const shell = { ...reviewSessionDetails([file("src/app.ts", "modified")]), turns: [sessionTurn("turn-1", [file("src/app.ts", "modified")])] };
  const draft = buildCommitPlanDraft({
    files: data.reviewSession.reviewFiles, riskAssessment: data.reviewSession.riskAssessment, turns: data.reviewSession.turns,
  });
  const baseInput = {
    cycle: null, repositoryStatus: data.repositoryStatus, sessions: [summary], shellsById: { "review-1": shell },
    fallbackSession: data.reviewSession, proposals: draft.proposals, disclosure: "currentAndExceptions",
  };
  const before = buildBranchCycleModel(baseInput);
  assert.ok(buildBranchCycleDecisionModel({
    commitDraft: draft, graph: before.graph, repositoryStatus: data.repositoryStatus,
    reviewSession: data.reviewSession, sessions: [summary],
  }).findings.some((item) => item.id === "unattributed:notes/unowned.md"));

  const after = buildBranchCycleModel({
    ...baseInput,
    workspaceState: {
      version: 1,
      attributionAssignments: [{
        id: "assignment-1", filePath: "notes/unowned.md", sessionId: "review-1", reason: "Confirmed by user",
        previousEvidenceLevel: "scanned", createdAt: "1765321400",
      }],
      readinessAcknowledgements: [],
      commitPlanAdjustments: { manuallyExcludedPaths: [], manuallyIncludedPaths: [], messageOverrides: {} },
    },
  });
  const assignedNode = after.graph.nodes.find((item) => item.id === "file:notes/unowned.md");
  assert.equal(assignedNode?.evidenceLevel, "assigned");
  assert.ok(after.graph.edges.some((edge) => edge.to === assignedNode?.id && edge.evidenceLevel === "assigned"));
  assert.equal(buildBranchCycleDecisionModel({
    commitDraft: draft, graph: after.graph, repositoryStatus: data.repositoryStatus,
    reviewSession: data.reviewSession, sessions: [summary],
  }).findings.some((item) => item.id === "unattributed:notes/unowned.md"), false);
});

run("classifies review files and assigns safe default decisions", () => {
  const cleanup = [cleanupItem("tmp/result.json", "delete")];

  assert.equal(buildReviewFile(file("src/service.ts", "modified"), cleanup).group, "task");
  assert.equal(buildReviewFile(file("src/api/task.ts", "modified"), cleanup).group, "related");
  assert.equal(buildReviewFile(file("debug/session.log", "untracked"), cleanup).decision, "exclude_from_commit");
  assert.equal(buildReviewFile(file("tmp/result.json", "untracked"), cleanup).decision, "delete_candidate");
});

run("groups turn files by impact and keeps suffix labels as secondary metadata", () => {
  const cleanup = [cleanupItem("debug/output.log", "review"), cleanupItem("tmp/result.json", "delete")];
  const files = [
    buildReviewFile(file("src/service.ts", "modified"), cleanup),
    buildReviewFile(file("tests/service.test.ts", "modified"), cleanup),
    buildReviewFile(file("vite.config.ts", "modified"), cleanup),
    buildReviewFile(file("docs/session.md", "modified"), cleanup),
    buildReviewFile(file("debug/output.log", "untracked"), cleanup),
    buildReviewFile(file("tmp/result.json", "untracked"), cleanup),
  ];

  const groups = groupTurnFiles(files);

  assert.deepEqual(groups.map((group) => group.id), ["core", "tests", "config", "docs", "temp"]);
  assert.deepEqual(groups.find((group) => group.id === "temp")?.files.map((item) => item.path), ["debug/output.log", "tmp/result.json"]);
  assert.equal(fileExtensionLabel("src/service.ts"), "TS");
  assert.equal(fileExtensionLabel("Dockerfile"), "DOCKER");
});

run("labels codex imported git binding as scanned import-time evidence", () => {
  const session = { ...reviewSessionDetails([file("src/service.ts", "modified")]), agentSource: "codex" };

  const binding = gitBindingForSession(session);

  assert.equal(binding.strength, "weak");
  assert.equal(binding.captureSource, "Scanned during Codex import");
  assert.equal(binding.confidenceLabel, "Scanned");
  assert.equal(binding.evidenceLevel, "scanned");
  assert.equal(binding.branch, "main");
  assert.equal(binding.headCommit, "def456");
});

run("labels manual session git binding as captured snapshot evidence", () => {
  const session = reviewSessionDetails([file("src/service.ts", "modified")]);

  const binding = gitBindingForSession(session);

  assert.equal(binding.strength, "captured");
  assert.equal(binding.captureSource, "Captured session snapshot");
  assert.equal(binding.confidenceLabel, "Captured");
  assert.equal(binding.evidenceLevel, "captured");
});

run("uses assigned branch relation without claiming execution proof", () => {
  const session = { ...reviewSessionDetails([file("src/service.ts", "modified")]), agentSource: "codex" };

  const binding = gitBindingForSession(session, {
    branch: "feature/manual-binding",
    headCommit: "1234567",
    updatedAt: "1765321500",
  });

  assert.equal(binding.strength, "manual");
  assert.equal(binding.captureSource, "Assigned branch relation");
  assert.equal(binding.confidenceLabel, "Assigned");
  assert.equal(binding.evidenceLevel, "assigned");
  assert.equal(binding.branch, "feature/manual-binding");
  assert.equal(binding.headCommit, "1234567");
  assert.match(binding.description, /not Git history/);
});

run("round-trips review context through query state", () => {
  const context = sanitizeReviewContext({
    filePath: "src/app.ts",
    sessionId: "session-1",
    turnId: "turn-2",
    view: "session",
  });

  const search = encodeReviewContextSearch(context, "?theme=dark");
  const decoded = sanitizeReviewContext(decodeReviewContextSearch(search));

  assert.equal(search, "?theme=dark&view=session&sessionId=session-1&turnId=turn-2&filePath=src%2Fapp.ts");
  assert.deepEqual(decoded, context);
});

run("sanitizes review context against available session turn and file ids", () => {
  const context = sanitizeReviewContext({
    filePath: "src/missing.ts",
    sessionId: "missing",
    turnId: "turn-missing",
    view: "changes",
  }, {
    filePaths: ["src/app.ts"],
    sessionIds: ["session-1"],
    turnIds: ["turn-1"],
  });

  assert.deepEqual(context, { view: "changes" });
  assert.equal(selectedTurnIdFromContext(context), "all");
});

run("classifies fact chain truth boundaries without making derived views factual", () => {
  assert.equal(classifyFactChainObject("session").layer, "fact");
  assert.equal(classifyFactChainObject("turn").editableByUser, false);
  assert.equal(classifyFactChainObject("curatedView").layer, "derivedView");
  assert.equal(classifyFactChainObject("commitProposal").layer, "proposal");
  assert.equal(classifyFactChainObject("undoPlan").layer, "commandPlan");
});

run("maps fact chain evidence to honest graph edge styles", () => {
  assert.equal(evidenceEdgeStyle("captured").lineStyle, "solid");
  assert.equal(evidenceEdgeStyle("scanned").lineStyle, "thin");
  assert.equal(evidenceEdgeStyle("assigned").lineStyle, "dashed");
  assert.equal(evidenceEdgeStyle("inferred").lineStyle, "dotted");
  assert.equal(evidenceEdgeStyle("known").lineStyle, "strong");
});

run("builds a reusable fact chain graph from session facts and commit proposals", () => {
  const files = [
    buildReviewFile(file("src/services/task.ts", "modified", 18, 2), []),
    buildReviewFile(file("tests/task.test.ts", "modified", 12, 1), []),
  ];
  const turn = { ...sessionTurn("turn-1", files), index: 1 };
  const session = {
    ...buildReviewSession(input(files)),
    agentSession: { ...buildReviewSession(input(files)).agentSession, title: "Fix task loader" },
    id: "review-1",
    reviewFiles: files,
    turns: [turn],
  };
  const draft = buildCommitPlanDraft({ files, riskAssessment: risk("low"), turns: [turn] });

  const graph = buildFactChainGraph({
    branch: "main",
    commitProposals: draft.proposals,
    headCommit: "abc123",
    repositoryPath: "E:/repo",
    session,
  });

  assert.deepEqual(graph.columns.map((column) => column.id), ["git", "session", "turn", "file", "commit"]);
  assert.ok(graph.nodes.some((node) => node.id === "session:review-1" && node.truthLayer === "fact"));
  assert.ok(graph.nodes.some((node) => node.id === "turn:turn-1" && node.target?.view === "session"));
  assert.ok(graph.nodes.some((node) => node.id === "file:src/services/task.ts" && node.target?.view === "changes"));
  assert.equal(graph.nodes.find((node) => node.id === "file:src/services/task.ts")?.laneId, "core");
  assert.equal(graph.nodes.find((node) => node.id === "file:tests/task.test.ts")?.laneId, "tests");
  assert.ok(graph.nodes.some((node) => node.kind === "commitProposal" && node.truthLayer === "proposal"));
  assert.ok(graph.edges.some((edge) => edge.relation === "modified" && edge.evidenceLevel === "captured"));
  assert.ok(graph.edges.some((edge) => edge.relation === "proposedFor" && edge.to.startsWith("proposal:")));
});

run("highlights fact chain upstream and downstream nodes from review context selection", () => {
  const files = [
    buildReviewFile(file("src/services/task.ts", "modified", 18, 2), []),
    buildReviewFile(file("tests/task.test.ts", "modified", 12, 1), []),
  ];
  const turn = { ...sessionTurn("turn-1", files), index: 1 };
  const session = { ...buildReviewSession(input(files)), id: "review-1", reviewFiles: files, turns: [turn] };
  const draft = buildCommitPlanDraft({ files, riskAssessment: risk("low"), turns: [turn] });
  const graph = buildFactChainGraph({
    branch: "main",
    commitProposals: draft.proposals,
    headCommit: "abc123",
    repositoryPath: "E:/repo",
    session,
  });

  const view = buildFactChainGraphView(graph, { filePath: "src/services/task.ts" });
  const activeFile = view.columns.flatMap((column) => column.nodes).find((node) => node.id === "file:src/services/task.ts");
  const unrelatedFile = view.columns.flatMap((column) => column.nodes).find((node) => node.id === "file:tests/task.test.ts");

  assert.equal(activeFile?.active, true);
  assert.equal(view.hasSelection, true);
  assert.equal(unrelatedFile?.dimmed, false);
  assert.ok(view.edgeBundles.some((bundle) => bundle.id === "turn->file"));
});

run("maps fact chain targets to review context coordinates", () => {
  assert.deepEqual(factTargetToReviewContext({
    filePath: "src/app.ts",
    sessionId: "session-1",
    turnId: "turn-2",
    view: "session",
  }), {
    filePath: "src/app.ts",
    sessionId: "session-1",
    turnId: "turn-2",
    view: "session",
  });
  assert.deepEqual(factTargetToReviewContext(undefined), {});
});

run("documents persistence boundaries for fact chain data", () => {
  assert.equal(factChainPersistenceBoundaries.frontendPreference.owner, "frontendPreference");
  assert.equal(factChainPersistenceBoundaries.backendEvidence.sourceOfTruth, "Rust/Tauri persistence and Git history.");
  assert.ok(factChainPersistenceBoundaries.derivedDraft.examples.includes("Undo command preview"));
});

run("builds context pack items with provenance quality and staleness", () => {
  const files = [buildReviewFile(file("src/service.ts", "modified"), [])];
  const turn = { ...sessionTurn("turn-1", files), status: "tested" };
  const session = { ...buildReviewSession(input(files)), id: "review-1", reviewFiles: files, turns: [turn] };

  const turnItem = contextItemFromTurn(session, turn, "1765321500");
  const eventItem = contextItemFromTurnEvent(session, turn, turn.events[0], 0, "1765321500");
  const fileItem = contextItemFromFile(session, files[0], turn, "1765321500");

  assert.equal(turnItem.quality, "verified");
  assert.equal(turnItem.source.turnId, "turn-1");
  assert.equal(eventItem.kind, "userInput");
  assert.equal(fileItem.source.filePath, "src/service.ts");
  assert.equal(stalenessForFiles(["src/service.ts"], ["src/service.ts"]), "stale");
});

run("edits context pack draft without mutating source facts", () => {
  const note = contextItemFromHumanNote("Remember to check null cases", "1765321500");
  const another = { ...note, id: "context:humanNote:second", title: "Second note" };
  const pack = addContextPackItem(createContextPack("Review seed", "1765321500"), note, "1765321501");
  const withSecond = addContextPackItem(pack, another, "1765321502");
  const moved = moveContextPackItem(withSecond, another.id, -1, "1765321503");
  const feedback = recordContextItemFeedback(moved, another.id, "useful", "1765321504");
  const removed = removeContextPackItem(feedback, note.id, "1765321505");

  assert.equal(contextPackSummary(withSecond).itemCount, 2);
  assert.equal(moved.items[0].id, another.id);
  assert.equal(feedback.items[0].feedback, "useful");
  assert.deepEqual(removed.items.map((item) => item.id), [another.id]);
});

run("exports context pack with honest quality and seed wording", () => {
  const pack = addContextPackItem(createContextPack("Review seed", "1765321500"), contextItemFromHumanNote("Use DAO guardrails", "1765321500"));

  assert.match(serializeContextPackAsContext(pack), /Quality: unverified/);
  assert.match(serializeContextPackAsAgentsSnippet(pack), /Treat stale or unverified items as hints/);
  assert.match(seedPromptFromContextPack(pack), /Seed a new coding session/);
});

run("builds curated review views as editable references over raw turns", () => {
  const files = [buildReviewFile(file("src/service.ts", "modified"), [])];
  const turns = [
    { ...sessionTurn("turn-1", files), index: 1 },
    { ...sessionTurn("turn-2", files), index: 2 },
    { ...sessionTurn("turn-3", files), index: 3 },
  ];
  const session = { ...buildReviewSession(input(files)), id: "review-1", reviewFiles: files, turns };

  const view = createCuratedReviewView(session, "1765321500");
  const hidden = toggleCuratedTurn(view, "turn-2", "1765321501");
  const movedOnce = moveCuratedTurn(hidden, "turn-3", -1, "1765321502");
  const moved = moveCuratedTurn(movedOnce, "turn-3", -1, "1765321503");
  const annotated = annotateCuratedTurn(moved, "turn-3", "Lead with the final fix", "1765321503");

  assert.deepEqual(visibleCuratedTurns(turns, annotated, false).map((turn) => turn.id), ["turn-3", "turn-1"]);
  assert.deepEqual(visibleCuratedTurns(turns, annotated, true).map((turn) => turn.id), ["turn-1", "turn-2", "turn-3"]);
  assert.equal(curatedReviewSummary(annotated).hiddenCount, 1);
  assert.equal(curatedReviewSummary(annotated).edited, true);
  assert.equal(curatedDisclosure(annotated), "Curated view · 2 of 3 turns · 1 sessions");
  assert.equal(curatedDownstreamDisclosure(annotated), "based on a curated view (2/3 turns)");

  const externalRef = {
    ...view.turnRefs[0],
    order: 99,
    sourceSessionId: "review-2",
    sourceSessionTitle: "Source Session B",
    turnId: "external-turn",
  };
  const ensured = ensureCuratedReviewView(session, { ...view, turnRefs: [...view.turnRefs, externalRef] }, "1765321504");
  assert.ok(ensured.turnRefs.some((ref) => ref.turnId === "external-turn" && ref.sourceSessionId === "review-2"));
});

run("generates undo commands only for the latest turn", () => {
  const files = [
    buildReviewFile(file("src/service.ts", "modified"), []),
    buildReviewFile(file("tmp/generated.json", "untracked"), []),
  ];
  const turns = [
    { ...sessionTurn("turn-1", [files[0]]), index: 1 },
    { ...sessionTurn("turn-2", files), index: 2 },
  ];

  const blocked = buildLatestTurnUndoPlan({ selectedTurnId: "turn-1", turns });
  const plan = buildLatestTurnUndoPlan({ selectedTurnId: "turn-2", turns });

  assert.equal(blocked.eligibility, "notLatest");
  assert.deepEqual(blocked.commands, []);
  assert.equal(plan.eligibility, "eligible");
  assert.match(undoPlanCommandText(plan), /git stash push -m "before undo Turn 02"/);
  assert.match(undoPlanCommandText(plan), /git restore -- "src\/service.ts"/);
  assert.match(undoPlanCommandText(plan), /git clean -f -- "tmp\/generated.json"/);
  assert.equal(plan.recoveryCommand, "git stash pop");
});

run("builds commit proposal stack from turn attribution and file roles", () => {
  const files = [
    buildReviewFile(file("src/services/task.ts", "modified", 18, 2), []),
    buildReviewFile(file("tests/task.test.ts", "modified", 12, 1), []),
    buildReviewFile(file("docs/task.md", "modified", 4, 0), []),
    buildReviewFile(file("debug/session.log", "untracked", 0, 0), []),
  ];
  const turns = [
    { ...sessionTurn("turn-1", [files[0], files[1]]), index: 1 },
    { ...sessionTurn("turn-2", [files[2]]), index: 2 },
  ];

  const draft = buildCommitPlanDraft({ files, riskAssessment: risk("low"), turns });

  assert.deepEqual(draft.proposals.map((proposal) => proposal.id), ["proposal:turn-1:core", "proposal:turn-1:tests", "proposal:turn-2:docs"]);
  assert.deepEqual(draft.excludedFiles.map((item) => item.path), ["debug/session.log"]);
  assert.equal(draft.proposals[0].evidenceLevel, "captured");
  assert.equal(draft.proposals[0].confidence, "high");
});

run("maps review facts to the Rust Commit Plan contract without AI fields", () => {
  const files = [buildReviewFile(file("src/services/task.ts", "modified", 18, 2), [])];
  const turns = [sessionTurn("turn-1", files)];

  const input = commitPlanInput(files, turns, "high");

  assert.deepEqual(input.files[0], {
    decision: "pending",
    group: "task",
    path: "src/services/task.ts",
    role: "core_change",
    status: "modified",
  });
  assert.deepEqual(input.turns, [{ changedFiles: ["src/services/task.ts"], id: "turn-1" }]);
  assert.equal(input.riskLevel, "high");
  assert.equal("fallbackMessage" in input, false);
});

run("applies manual commit proposal include exclude adjustments", () => {
  const files = [
    buildReviewFile(file("src/service.ts", "modified"), []),
    buildReviewFile(file("tmp/result.json", "untracked"), []),
  ];
  const draft = buildCommitPlanDraft({ files, riskAssessment: risk("medium"), turns: [sessionTurn("turn-1", files)] });

  const adjusted = applyCommitPlanAdjustments(draft, {
    manuallyExcludedPaths: ["src/service.ts"],
    manuallyIncludedPaths: ["tmp/result.json"],
    messageOverrides: { "proposal:assigned:included": "chore: include reviewed temp result" },
  });

  assert.deepEqual(adjusted.proposals.map((proposal) => proposal.files), [["tmp/result.json"]]);
  assert.deepEqual(adjusted.excludedFiles.map((item) => item.path), ["src/service.ts"]);
  assert.equal(adjusted.proposals[0].evidenceLevel, "assigned");
});

run("serializes commit proposal commands without executing git", () => {
  const proposal = {
    confidence: "medium",
    evidenceLevel: "captured",
    files: ["src/a file.ts"],
    id: "proposal:test",
    message: "fix: handle \"quoted\" path",
    reason: "test",
    sourceTurnIds: ["turn-1"],
    type: "fix",
  };

  assert.equal(commitProposalCommands(proposal), "git add -- \"src/a file.ts\"\ngit commit -m \"fix: handle \\\"quoted\\\" path\"");
  assert.equal(commitPlanCommands({ excludedFiles: [], proposals: [proposal] }), commitProposalCommands(proposal));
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

run("shows warning text for loaded diffs without displayable hunks", () => {
  const unavailable = { path: "src/empty.ts", kind: "unavailable", hunks: [], warning: "No text diff is available for this file" };

  assert.deepEqual(displayLinesForDiff(unavailable, "No diff"), ["No text diff is available for this file"]);
  assert.deepEqual(displayLinesForDiff(null, "No diff"), ["No diff"]);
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
  assert.equal(canRequestProgressiveResource("success", false), true);
  assert.equal(canRequestProgressiveResource("success", true), false);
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

function risk(level) {
  return { impactedAreas: [], level, reasons: [], score: level === "high" ? 80 : level === "medium" ? 45 : 10, suggestedVerification: [] };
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

function liveV2Data(changes) {
  const data = buildLiveV2Data({
    repositoryPath: "E:/repo",
    repositoryStatus: repositoryStatus(changes),
    selectedDiff: null,
    selectedTask: null,
    reviewSessions: [],
    summary: null,
    cleanup: [],
    commit: null,
  });
  assert.ok(data);
  return data;
}

function workspaceEntryInput(liveData) {
  return {
    runtime: "tauri",
    demoRequested: false,
    repositoryPath: "E:/repo",
    repositoryStatus: "success",
    repositoryError: null,
    reviewSessionStatus: "success",
    reviewSessionError: null,
    liveData,
    demoData: liveData,
  };
}

function activity(id, taskGroup) {
  return {
    id,
    title: id,
    status: "Reviewing",
    source: "codex",
    time: "now",
    branch: "main",
    headCommit: "abc123",
    fileCount: 1,
    turnCount: 1,
    additions: 1,
    deletions: 0,
    taskGroup,
  };
}

function dictionaryKeys(value, prefix = "") {
  return Object.entries(value).flatMap(([key, item]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return item && typeof item === "object" && !Array.isArray(item) ? [path, ...dictionaryKeys(item, path)] : [path];
  }).sort();
}

function run(name, assertion) {
  assertion();
  console.log(`ok - ${name}`);
}
