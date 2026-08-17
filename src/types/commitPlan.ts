import type { FileChangeStatus, SessionTurn } from "./contracts";
import type {
  ReviewDecision,
  ReviewFile,
  ReviewFileGroup,
  ReviewFileRole,
  RiskLevel,
} from "./reviewSession";

export type CommitPlanProposalType = "feat" | "fix" | "test" | "docs" | "chore" | "refactor";
export type CommitPlanConfidence = "low" | "medium" | "high";
export type CommitPlanEvidenceLevel = "scanned" | "captured" | "assigned" | "inferred" | "known";
export type CommitPlanCheckStatus = "passed" | "warning" | "failed";

export interface GenerateCommitPlanInput {
  files: CommitPlanFileInput[];
  turns: CommitPlanTurnInput[];
  riskLevel: RiskLevel;
}

export interface CommitPlanFileInput {
  path: string;
  status: FileChangeStatus;
  group: ReviewFileGroup;
  role: ReviewFileRole;
  decision: ReviewDecision;
}

export interface CommitPlanTurnInput {
  id: string;
  changedFiles: string[];
}

export interface DeterministicCommitPlan {
  id: string;
  version: number;
  proposals: CommitPlanProposal[];
  excludedFiles: CommitPlanExcludedFile[];
  reviewChecks: CommitPlanReviewCheck[];
}

export interface CommitPlanProposal {
  confidence: CommitPlanConfidence;
  evidenceLevel: CommitPlanEvidenceLevel;
  files: string[];
  id: string;
  message: string;
  reason: string;
  sourceTurnIds: string[];
  type: CommitPlanProposalType;
}

export interface CommitPlanExcludedFile {
  evidenceLevel: CommitPlanEvidenceLevel;
  path: string;
  reason: string;
  sourceTurnIds: string[];
}

export interface CommitPlanReviewCheck {
  id: string;
  status: CommitPlanCheckStatus;
  reason: string;
}

export function commitPlanInput(
  files: ReviewFile[],
  turns: SessionTurn[],
  riskLevel: RiskLevel,
): GenerateCommitPlanInput {
  return {
    files: files.map(({ path, status, group, role, decision }) => ({
      path,
      status,
      group,
      role,
      decision,
    })),
    turns: turns.map((turn) => ({
      id: turn.id,
      changedFiles: turn.changedFiles.map((file) => file.path),
    })),
    riskLevel,
  };
}
