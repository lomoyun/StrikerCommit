import type { BranchCycleWorkspaceState } from "../../types/contracts";
import type { CommitProposal } from "./commitProposalModel";
import type { DecisionFinding } from "./branchCycleDecisionModel";

export function branchCycleWorkspaceActions(
  state: BranchCycleWorkspaceState,
  onSave?: (state: BranchCycleWorkspaceState) => Promise<void>,
) {
  const save = (next: BranchCycleWorkspaceState) => persist(onSave, next);
  return {
    acknowledge: (finding: DecisionFinding, reason: string) => save(acknowledgedState(state, finding, reason)),
    assign: (finding: DecisionFinding, sessionId: string, reason: string) => save(assignedState(state, finding, sessionId, reason)),
    editProposal: (proposal: CommitProposal | undefined, message: string) => save(editedProposalState(state, proposal, message)),
    exclude: (finding: DecisionFinding) => save(excludedState(state, finding)),
  };
}

function persist(onSave: ((state: BranchCycleWorkspaceState) => Promise<void>) | undefined, next: BranchCycleWorkspaceState) {
  if (onSave) void onSave(next).catch(() => undefined);
}

function acknowledgedState(state: BranchCycleWorkspaceState, finding: DecisionFinding, reason: string) {
  return {
    ...state,
    readinessAcknowledgements: [
      ...state.readinessAcknowledgements.filter((item) => item.findingId !== finding.id),
      {
        id: "ack:" + finding.id, findingId: finding.id, reason,
        previousEvidenceLevel: finding.evidenceLevel, createdAt: nowEpoch(),
      },
    ],
  };
}

function assignedState(state: BranchCycleWorkspaceState, finding: DecisionFinding, sessionId: string, reason: string) {
  const filePath = finding.target?.filePath;
  if (!filePath) return state;
  return {
    ...state,
    attributionAssignments: [
      ...state.attributionAssignments.filter((item) => item.filePath !== filePath),
      {
        id: "assignment:" + filePath + ":" + sessionId, filePath, sessionId, reason,
        previousEvidenceLevel: finding.evidenceLevel, createdAt: nowEpoch(),
      },
    ],
  };
}

function excludedState(state: BranchCycleWorkspaceState, finding: DecisionFinding) {
  const filePath = finding.target?.filePath;
  if (!filePath) return state;
  const current = state.commitPlanAdjustments;
  return {
    ...state,
    commitPlanAdjustments: {
      ...current,
      manuallyExcludedPaths: [...new Set([...current.manuallyExcludedPaths, filePath])],
      manuallyIncludedPaths: current.manuallyIncludedPaths.filter((path) => path !== filePath),
    },
  };
}

function editedProposalState(state: BranchCycleWorkspaceState, proposal: CommitProposal | undefined, message: string) {
  if (!proposal) return state;
  const current = state.commitPlanAdjustments;
  return {
    ...state,
    commitPlanAdjustments: {
      ...current,
      messageOverrides: { ...current.messageOverrides, [proposal.id]: message },
    },
  };
}

function nowEpoch() {
  return Math.floor(Date.now() / 1000).toString();
}
