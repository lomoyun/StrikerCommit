import type { CleanupSuggestion, SessionTurn } from "../../types/contracts";
import type { CommitPlan, ReviewFile, RiskAssessment } from "../../types/reviewSession";

export interface TurnScopeSummary {
  fileCount: number;
  commandCount: number;
  additions: number;
  deletions: number;
  cleanupCount: number;
  riskScore: number;
  riskReasons: RiskAssessment["reasons"];
  includedCount: number;
  excludedCount: number;
}

export function pathsForTurn(turn: SessionTurn | null): string[] | null {
  return turn ? turn.changedFiles.map((file) => file.path) : null;
}

export function scopedCleanup(cleanup: CleanupSuggestion[], scopePaths?: string[] | null) {
  if (!scopePaths) return cleanup;
  const paths = new Set(scopePaths);
  return cleanup.filter((item) => paths.has(item.path));
}

export function scopedCommitCounts(plan: CommitPlan, scopePaths?: string[] | null) {
  if (!scopePaths) {
    return { included: plan.recommendedFiles.length, excluded: plan.excludedFiles.length };
  }
  const paths = new Set(scopePaths);
  return {
    included: plan.recommendedFiles.filter((path) => paths.has(path)).length,
    excluded: plan.excludedFiles.filter((path) => paths.has(path)).length,
  };
}

export function scopedRisk(risk: RiskAssessment, scopePaths?: string[] | null) {
  if (!scopePaths) return risk;
  const paths = new Set(scopePaths);
  const reasons = risk.reasons.filter((reason) => reason.relatedFiles.some((path) => paths.has(path)));
  const score = risk.reasons.length ? Math.round(risk.score * (reasons.length / risk.reasons.length)) : 0;
  return { ...risk, reasons, score };
}

export function buildTurnScopeSummary(input: {
  cleanup: CleanupSuggestion[];
  commitPlan: CommitPlan;
  reviewFiles: ReviewFile[];
  riskAssessment: RiskAssessment;
  turn: SessionTurn | null;
}): TurnScopeSummary {
  const scopePaths = pathsForTurn(input.turn);
  const cleanup = scopedCleanup(input.cleanup, scopePaths);
  const risk = scopedRisk(input.riskAssessment, scopePaths);
  const commit = scopedCommitCounts(input.commitPlan, scopePaths);

  return {
    fileCount: input.reviewFiles.length,
    commandCount: input.turn?.commands.length ?? 0,
    additions: input.reviewFiles.reduce((total, file) => total + file.additions, 0),
    deletions: input.reviewFiles.reduce((total, file) => total + file.deletions, 0),
    cleanupCount: cleanup.length,
    riskScore: risk.score,
    riskReasons: risk.reasons,
    includedCount: commit.included,
    excludedCount: commit.excluded,
  };
}
