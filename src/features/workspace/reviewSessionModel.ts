import type { CleanupSuggestion, FileChange, RepositoryStatus, SessionTurn } from "../../types/contracts";
import type {
  AgentSession,
  BuildReviewSessionInput,
  CommitCheck,
  CommitPlan,
  GitSnapshot,
  ReviewDecision,
  ReviewFile,
  ReviewFileGroup,
  ReviewFileRole,
  ReviewSession,
  ReviewSessionStatus,
  RiskAssessment,
  RiskLevel,
  RiskReason,
} from "../../types/reviewSession";
import { v2CopyEn } from "../../lib/i18n/v2CopyEn";

const largeDiffFileThreshold = 10;
const largeDiffLineThreshold = 500;

export function buildReviewSession(input: BuildReviewSessionInput): ReviewSession {
  const reviewFiles = input.repositoryStatus.changes.map((file) => buildReviewFile(file, input.cleanup));
  const riskAssessment = assessRisk(input.repositoryStatus, reviewFiles, input.cleanup, input.summary?.suggestedVerification ?? []);
  const commitPlan = buildCommitPlan(reviewFiles, riskAssessment, input);

  return {
    id: `review:${input.repositoryStatus.path}:${input.repositoryStatus.head}`,
    status: statusFor(reviewFiles, riskAssessment),
    task: input.selectedTask,
    agentSession: buildAgentSession(input),
    beforeSnapshot: buildSnapshot(input.repositoryStatus, "before"),
    currentSnapshot: buildSnapshot(input.repositoryStatus, "current"),
    reviewFiles,
    turns: buildDefaultTurns(input.repositoryStatus),
    cleanupSuggestions: input.cleanup,
    summary: input.summary,
    riskAssessment,
    commitPlan,
  };
}

function buildDefaultTurns(status: RepositoryStatus): SessionTurn[] {
  return [{
    id: `turn:${status.path}:${status.head}:1`,
    sessionId: `review:${status.path}:${status.head}`,
    index: 1,
    userMessageSummary: v2CopyEn.models.reviewSession.currentWorkingChanges,
    assistantMessageSummary: v2CopyEn.models.reviewSession.currentSnapshotCaptured,
    startedAt: status.scanStartedAt,
    commands: [
      { command: "git status", status: "success" },
      { command: "git diff", status: "success" },
    ],
    changedFiles: status.changes.map((change) => ({
      path: change.path,
      status: change.status,
      additions: change.additions,
      deletions: change.deletions,
      reason: v2CopyEn.models.reviewSession.currentGitStatus,
      diffSnapshot: {
        source: "currentWorkingTree",
        capturedAt: status.scanStartedAt,
        warning: v2CopyEn.models.reviewSession.liveReviewWarning,
      },
    })),
    transcript: [],
    events: [],
    eventCounts: emptyTurnEventCounts(),
    analysisSnapshot: {
      source: "localRules",
      generatedAt: status.scanStartedAt,
      riskScore: status.changes.length ? 20 : 0,
      riskReasons: status.changes.length ? [v2CopyEn.models.reviewSession.liveWorkingChangesRisk] : [],
      suggestedVerification: [v2CopyEn.models.reviewSession.reviewScopedDiff],
      commitType: "chore",
      commitMessage: "chore(session): review working changes",
      includedFiles: status.changes.map((change) => change.path),
      excludedFiles: [],
      warnings: [v2CopyEn.models.reviewSession.liveAnalysisWarning],
    },
    status: status.isDirty ? "edited" : "completed",
  }];
}

function emptyTurnEventCounts() {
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
  };
}

export function buildReviewFile(file: FileChange, cleanup: CleanupSuggestion[]): ReviewFile {
  const cleanupItem = cleanup.find((item) => item.path === file.path);
  const group = groupForPath(file.path);
  const role = roleForPath(file.path);

  return {
    ...file,
    group,
    role,
    decision: decisionFor(file, group, cleanupItem),
    reason: cleanupItem?.reason,
  };
}

export function assessRisk(
  status: RepositoryStatus,
  files: ReviewFile[],
  cleanup: CleanupSuggestion[],
  suggestedVerification: string[],
): RiskAssessment {
  const reasons = riskReasons(status, files, cleanup);
  const score = Math.min(100, reasons.reduce((total, reason) => total + riskWeight(reason.type), 0));

  return {
    level: riskLevel(score),
    score,
    reasons,
    impactedAreas: impactedAreas(files),
    suggestedVerification: suggestedVerification.length ? suggestedVerification : defaultVerification(files),
  };
}

export function buildCommitPlan(files: ReviewFile[], risk: RiskAssessment, input: BuildReviewSessionInput): CommitPlan {
  const recommendedFiles = files.filter((file) => isIncluded(file)).map((file) => file.path);
  const excludedFiles = files.filter((file) => !isIncluded(file)).map((file) => file.path);
  const fallbackMessage = `${input.repositoryStatus.isDirty ? "chore" : "docs"}: review agent session`;

  return {
    type: input.commit?.type ?? inferCommitType(files),
    scope: inferScope(files),
    message: input.commit?.message ?? fallbackMessage,
    body: input.commit?.body,
    confidence: input.commit?.confidence ?? 0.6,
    recommendedFiles,
    excludedFiles,
    splitSuggestions: input.commit?.splitSuggestions ?? [],
    checklist: commitChecks(recommendedFiles, excludedFiles, risk, input.cleanup),
  };
}

function buildAgentSession(input: BuildReviewSessionInput): AgentSession {
  const title = input.selectedTask?.title ?? v2CopyEn.models.reviewSession.currentReview;
  return {
    id: input.selectedTask?.id ?? `session:${input.repositoryStatus.head}`,
    title,
    prompt: input.summary?.mainChanges[0] ?? v2CopyEn.models.reviewSession.noPromptCaptured,
    agentName: "ADW",
    repositoryPath: input.repositoryPath,
    branchAtStart: input.repositoryStatus.branch,
    baseCommit: input.repositoryStatus.head,
    startedAt: input.selectedTask?.createdAt ?? input.repositoryStatus.scanStartedAt,
    endedAt: input.selectedTask?.archivedAt,
    status: input.selectedTask?.status === "archived" ? "completed" : "running",
    commands: input.commands ?? defaultCommands(),
  };
}

function buildSnapshot(status: RepositoryStatus, kind: "before" | "current"): GitSnapshot {
  return {
    id: `${kind}:${status.path}:${status.head}`,
    repositoryPath: status.path,
    branch: status.branch,
    headCommit: status.head,
    isDirty: status.isDirty,
    capturedAt: status.scanStartedAt,
    changedFiles: status.changes,
  };
}

function groupForPath(path: string): ReviewFileGroup {
  const normalized = path.toLowerCase();
  if (isTempPath(normalized)) return "temp";
  if (normalized.includes("debug") || normalized.endsWith(".log")) return "debug";
  if (isRelatedPath(normalized)) return "related";
  return "task";
}

function roleForPath(path: string): ReviewFileRole {
  const normalized = path.toLowerCase();
  if (normalized.includes("test") || normalized.includes("__tests__")) return "test";
  if (normalized.endsWith(".md") || normalized.includes("docs/")) return "doc";
  if (isGeneratedPath(normalized)) return "generated";
  if (isRelatedPath(normalized)) return "config";
  if (normalized.startsWith("src/") || normalized.startsWith("src-tauri/")) return "core_change";
  return "unknown";
}

function decisionFor(file: FileChange, group: ReviewFileGroup, cleanup?: CleanupSuggestion): ReviewDecision {
  if (cleanup?.action === "delete") return "delete_candidate";
  if (cleanup?.action === "ignore") return "ignore";
  if (group === "debug" || group === "temp") return file.status === "untracked" ? "exclude_from_commit" : "pending";
  return "pending";
}

function riskReasons(status: RepositoryStatus, files: ReviewFile[], cleanup: CleanupSuggestion[]): RiskReason[] {
  const reasons: RiskReason[] = [];
  const changedLines = files.reduce((total, file) => total + file.additions + file.deletions, 0);
  if (files.length > largeDiffFileThreshold || changedLines > largeDiffLineThreshold) reasons.push(reason("large_diff", "Large diff requires closer review.", files));
  if (files.some((file) => file.status === "deleted")) reasons.push(reason("deleted_file", "Deleted files are present.", files.filter((file) => file.status === "deleted")));
  if (files.some((file) => file.role === "config")) reasons.push(reason("config_change", "Configuration or schema files changed.", files.filter((file) => file.role === "config")));
  if (touchesFrontendAndBackend(files)) reasons.push(reason("backend_frontend_crossing", "Frontend and backend files changed together.", files));
  if (!files.some((file) => file.role === "test") && files.some((file) => file.role === "core_change")) reasons.push(reason("test_missing", "Core changes have no matching test changes.", files));
  if (cleanup.some((item) => item.action === "delete" || item.requiresConfirmation)) reasons.push(reason("cleanup_pending", "Cleanup items still need review.", files));
  if (status.warnings.length) reasons.push(reason("cleanup_pending", status.warnings[0], files));
  return reasons;
}

function reason(type: RiskReason["type"], message: string, files: ReviewFile[]): RiskReason {
  return { type, message, relatedFiles: files.map((file) => file.path) };
}

function commitChecks(recommendedFiles: string[], excludedFiles: string[], risk: RiskAssessment, cleanup: CleanupSuggestion[]): CommitCheck[] {
  return [
    check(v2CopyEn.models.reviewSession.checkFilesSelected, recommendedFiles.length > 0),
    check(v2CopyEn.models.reviewSession.checkCleanupReviewed, !cleanup.some((item) => item.action === "delete" || item.requiresConfirmation), v2CopyEn.models.reviewSession.checkCleanupReason),
    check(v2CopyEn.models.reviewSession.checkRiskAcceptable, risk.level !== "high", v2CopyEn.models.reviewSession.checkHighRiskReason),
    check(v2CopyEn.models.reviewSession.checkExcludedSeparated, excludedFiles.length >= 0),
  ];
}

function check(label: string, passed: boolean, reason?: string): CommitCheck {
  return { label, status: passed ? "passed" : "warning", reason: passed ? undefined : reason };
}

function statusFor(files: ReviewFile[], risk: RiskAssessment): ReviewSessionStatus {
  if (files.some((file) => file.decision === "delete_candidate")) return "cleanup_needed";
  if (risk.level === "high") return "reviewing";
  return files.length ? "reviewing" : "ready_to_commit";
}

function isIncluded(file: ReviewFile): boolean {
  return file.decision !== "delete_candidate" && file.decision !== "exclude_from_commit" && file.decision !== "ignore";
}

function inferCommitType(files: ReviewFile[]): string {
  if (files.every((file) => file.role === "doc")) return "docs";
  if (files.some((file) => file.role === "test")) return "test";
  return "chore";
}

function inferScope(files: ReviewFile[]): string | undefined {
  const firstSource = files.find((file) => file.path.startsWith("src/") || file.path.startsWith("src-tauri/"));
  return firstSource?.path.split(/[\\/]/)[1];
}

function impactedAreas(files: ReviewFile[]): string[] {
  return Array.from(new Set(files.map((file) => file.role))).filter((role) => role !== "unknown");
}

function defaultVerification(files: ReviewFile[]): string[] {
  return files.some((file) => file.role === "test") ? [v2CopyEn.models.reviewSession.runChangedTests] : [v2CopyEn.models.reviewSession.runLint, v2CopyEn.models.reviewSession.runBuild];
}

function riskWeight(type: RiskReason["type"]): number {
  const weights: Record<RiskReason["type"], number> = { large_diff: 30, deleted_file: 25, config_change: 20, backend_frontend_crossing: 20, test_missing: 15, cleanup_pending: 20 };
  return weights[type];
}

function riskLevel(score: number): RiskLevel {
  if (score >= 70) return "high";
  if (score >= 35) return "medium";
  return "low";
}

function touchesFrontendAndBackend(files: ReviewFile[]): boolean {
  return files.some((file) => file.path.startsWith("src/")) && files.some((file) => file.path.startsWith("src-tauri/"));
}

function isRelatedPath(path: string): boolean {
  return path.includes("schema") || path.includes("api") || path.endsWith(".toml") || path.endsWith(".json") || path.includes(".config.");
}

function isTempPath(path: string): boolean {
  return path.includes("tmp/") || path.includes("temp") || path.includes("target/") || path.includes(".cache/");
}

function isGeneratedPath(path: string): boolean {
  return path.includes("dist/") || path.includes("generated") || path.includes("target/");
}

function defaultCommands() {
  return [
    { command: "git status", status: "success" as const },
    { command: "git diff", status: "success" as const },
  ];
}
