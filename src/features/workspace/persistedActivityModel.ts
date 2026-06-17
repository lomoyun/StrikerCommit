import type { FileDiff, GitSnapshotRecord, RepositoryStatus, ReviewFileDecisionRecord, ReviewSessionDetails } from "../../types/contracts";
import type { GitSnapshot, ReviewDecision, ReviewFile, ReviewSession, ReviewSessionStatus } from "../../types/reviewSession";
import { assessRisk, buildCommitPlan, buildReviewSession } from "./reviewSessionModel";

type BuildReviewSessionInput = Parameters<typeof buildReviewSession>[0];

export function repositoryStatusFromSnapshot(snapshot: GitSnapshotRecord): RepositoryStatus {
  return {
    path: snapshot.repositoryPath,
    branch: snapshot.branch,
    head: snapshot.headCommit,
    isDirty: snapshot.isDirty,
    scanStartedAt: snapshot.capturedAt,
    scanDurationMs: 0,
    changes: snapshot.changedFiles,
    warnings: [],
  };
}

export function restorePersistedReviewSession(
  session: ReviewSession,
  details: ReviewSessionDetails,
  input: BuildReviewSessionInput,
): ReviewSession {
  const reviewFiles = restoreReviewFiles(session.reviewFiles, details.reviewFiles);
  const riskAssessment = assessRisk(input.repositoryStatus, reviewFiles, input.cleanup, input.summary?.suggestedVerification ?? []);
  const commitPlan = buildCommitPlan(reviewFiles, riskAssessment, input);

  return {
    ...session,
    id: details.id,
    status: restoreStatus(details.status, reviewFiles),
    agentSession: {
      ...session.agentSession,
      id: details.agentSessionId,
      title: details.title,
      prompt: details.prompt ?? session.agentSession.prompt,
      agentName: details.agentName,
      repositoryPath: details.repositoryPath,
      branchAtStart: details.branchAtStart,
      baseCommit: details.baseCommit,
      startedAt: details.startedAt,
      endedAt: details.endedAt,
      status: restoreAgentStatus(details.agentStatus),
    },
    beforeSnapshot: snapshotRecordToView(details.beforeSnapshot),
    currentSnapshot: snapshotRecordToView(details.currentSnapshot),
    reviewFiles,
    turns: details.turns,
    riskAssessment,
    commitPlan,
  };
}

export function keepDiffForStatus(diff: FileDiff | null, status: RepositoryStatus): FileDiff | null {
  return diff && status.changes.some((change) => change.path === diff.path) ? diff : null;
}

function restoreReviewFiles(files: ReviewFile[], records: ReviewFileDecisionRecord[]): ReviewFile[] {
  const recordByPath = new Map(records.map((record) => [record.path, record]));
  return files.map((file) => {
    const record = recordByPath.get(file.path);
    return {
      ...file,
      decision: validDecision(record?.decision) ?? file.decision,
      reason: record?.reason ?? file.reason,
    };
  });
}

function snapshotRecordToView(snapshot: GitSnapshotRecord): GitSnapshot {
  return {
    id: snapshot.id,
    repositoryPath: snapshot.repositoryPath,
    branch: snapshot.branch,
    headCommit: snapshot.headCommit,
    isDirty: snapshot.isDirty,
    capturedAt: snapshot.capturedAt,
    changedFiles: snapshot.changedFiles,
  };
}

function restoreStatus(status: string, files: ReviewFile[]): ReviewSessionStatus {
  if (status === "committed" || status === "cleanup_needed" || status === "ready_to_commit" || status === "reviewing") {
    return status;
  }
  return files.length ? "reviewing" : "ready_to_commit";
}

function restoreAgentStatus(status: string): ReviewSession["agentSession"]["status"] {
  if (status === "completed" || status === "failed" || status === "interrupted") return status;
  return "running";
}

function validDecision(value?: string): ReviewDecision | undefined {
  const valid: ReviewDecision[] = ["pending", "keep", "stage_candidate", "ignore", "delete_candidate", "exclude_from_commit"];
  return valid.find((decision) => decision === value);
}
