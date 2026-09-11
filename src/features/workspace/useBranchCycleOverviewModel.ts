import { useEffect, useMemo } from "react";
import type {
  AsyncStatus,
  BranchCycleWorkspaceRecord,
  GitBranchCycle,
  ReviewSessionShell,
  ReviewSessionSummary,
} from "../../types/contracts";
import { buildBranchCycleModel, type BranchCycleDisclosure } from "./branchCycleModel";
import { buildBranchCycleDecisionModel } from "./branchCycleDecisionModel";
import { applyCommitPlanAdjustments, buildCommitPlanDraft } from "./commitProposalModel";
import { emptyBranchCycleWorkspaceState } from "./useBranchCycleWorkspace";
import type { V2Data } from "./v2Model";

interface BranchCycleOverviewModelInput {
  branchCycle: GitBranchCycle | null;
  data: V2Data;
  disclosure: BranchCycleDisclosure;
  reviewSessions: ReviewSessionSummary[];
  sessionShellById: Record<string, ReviewSessionShell>;
  shellStatusById: Record<string, AsyncStatus>;
  workspaceRecord?: BranchCycleWorkspaceRecord | null;
  onLoadSessionShell: (sessionId: string) => void;
}

export function useBranchCycleOverviewModel(input: BranchCycleOverviewModelInput) {
  const matchingSessions = useMemo(
    () => input.reviewSessions.filter((session) => session.branch === input.data.branch),
    [input.data.branch, input.reviewSessions],
  );
  usePrioritySessionShells(matchingSessions, input.sessionShellById, input.shellStatusById, input.onLoadSessionShell);
  const workspaceState = useMemo(
    () => input.workspaceRecord && !input.workspaceRecord.stale ? input.workspaceRecord.state : emptyBranchCycleWorkspaceState(),
    [input.workspaceRecord],
  );
  const baseDraft = useMemo(() => buildCommitPlanDraft({
    files: input.data.reviewSession.reviewFiles,
    riskAssessment: input.data.reviewSession.riskAssessment,
    turns: input.data.reviewSession.turns,
  }), [input.data.reviewSession]);
  const commitDraft = useMemo(
    () => applyCommitPlanAdjustments(baseDraft, workspaceState.commitPlanAdjustments),
    [baseDraft, workspaceState.commitPlanAdjustments],
  );
  const model = useMemo(() => buildBranchCycleModel({
    cycle: input.branchCycle,
    repositoryStatus: input.data.repositoryStatus,
    sessions: matchingSessions,
    shellsById: input.sessionShellById,
    fallbackSession: input.data.reviewSession,
    proposals: commitDraft.proposals,
    disclosure: input.disclosure,
    workspaceState,
  }), [commitDraft.proposals, input.branchCycle, input.data.repositoryStatus, input.data.reviewSession, input.disclosure, input.sessionShellById, matchingSessions, workspaceState]);
  const decision = useMemo(() => buildBranchCycleDecisionModel({
    acknowledgedFindingIds: workspaceState.readinessAcknowledgements.map((item) => item.findingId),
    commitDraft,
    graph: model.graph,
    repositoryStatus: input.data.repositoryStatus,
    reviewSession: input.data.reviewSession,
    sessions: matchingSessions,
  }), [commitDraft, input.data.repositoryStatus, input.data.reviewSession, matchingSessions, model.graph, workspaceState.readinessAcknowledgements]);
  return { commitDraft, decision, matchingSessions, model, workspaceState };
}

function usePrioritySessionShells(
  sessions: ReviewSessionSummary[],
  shells: Record<string, ReviewSessionShell>,
  statuses: Record<string, AsyncStatus>,
  onLoad: (sessionId: string) => void,
) {
  useEffect(() => {
    for (const session of prioritySessions(sessions)) {
      if (!shells[session.id] && (statuses[session.id] ?? "idle") === "idle") onLoad(session.id);
    }
  }, [onLoad, sessions, shells, statuses]);
}

function prioritySessions(sessions: ReviewSessionSummary[]) {
  return sessions.slice().sort((first, second) =>
    sessionPriority(first.status) - sessionPriority(second.status) || second.updatedAt.localeCompare(first.updatedAt)).slice(0, 4);
}

function sessionPriority(status: string) {
  const normalized = status.toLowerCase();
  if (normalized.includes("fail")) return 0;
  if (normalized.includes("review") || normalized.includes("running")) return 1;
  return 2;
}
