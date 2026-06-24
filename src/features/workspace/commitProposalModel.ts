import type { SessionTurn } from "../../types/contracts";
import type { ReviewFile, RiskAssessment } from "../../types/reviewSession";
import { evidenceLabel, type EvidenceLevel } from "./evidenceModel";
import { turnFileGroupFor, turnFileGroupLabels, type TurnFileGroupId } from "./turnFileGroupingModel";

export type CommitProposalType = "feat" | "fix" | "test" | "docs" | "chore" | "refactor";
export type CommitProposalConfidence = "low" | "medium" | "high";
export type { EvidenceLevel } from "./evidenceModel";

export interface CommitProposal {
  confidence: CommitProposalConfidence;
  evidenceLevel: EvidenceLevel;
  files: string[];
  id: string;
  message: string;
  reason: string;
  sourceTurnIds: string[];
  type: CommitProposalType;
}

export interface ExcludedFileProposal {
  evidenceLevel: EvidenceLevel;
  path: string;
  reason: string;
  sourceTurnIds: string[];
}

export interface CommitPlanDraft {
  excludedFiles: ExcludedFileProposal[];
  proposals: CommitProposal[];
}

export interface CommitPlanAdjustments {
  manuallyExcludedPaths?: string[];
  manuallyIncludedPaths?: string[];
  messageOverrides?: Record<string, string>;
}

interface CommitPlanDraftInput {
  fallbackMessage?: string;
  files: ReviewFile[];
  riskAssessment: RiskAssessment;
  turns: SessionTurn[];
}

interface ProposalGroup {
  bucket: TurnFileGroupId;
  files: ReviewFile[];
  sourceTurnIds: string[];
}

export function buildCommitPlanDraft(input: CommitPlanDraftInput): CommitPlanDraft {
  const groups = new Map<string, ProposalGroup>();
  const excludedFiles: ExcludedFileProposal[] = [];
  for (const file of input.files) {
    const sourceTurnIds = sourceTurnIdsForFile(input.turns, file.path);
    const reason = exclusionReason(file);
    if (reason) {
      excludedFiles.push({ evidenceLevel: sourceTurnIds.length ? "captured" : "scanned", path: file.path, reason, sourceTurnIds });
      continue;
    }
    const bucket = turnFileGroupFor(file);
    const key = `${primaryTurnId(sourceTurnIds)}:${bucket}`;
    const group = groups.get(key) ?? { bucket, files: [], sourceTurnIds };
    group.files.push(file);
    group.sourceTurnIds = mergeIds(group.sourceTurnIds, sourceTurnIds);
    groups.set(key, group);
  }
  return {
    excludedFiles,
    proposals: [...groups.values()].map((group) => proposalForGroup(group, input)).filter((proposal) => proposal.files.length),
  };
}

export function applyCommitPlanAdjustments(draft: CommitPlanDraft, adjustments: CommitPlanAdjustments): CommitPlanDraft {
  const manualExcluded = new Set(adjustments.manuallyExcludedPaths ?? []);
  const manualIncluded = new Set(adjustments.manuallyIncludedPaths ?? []);
  const excludedFiles = draft.excludedFiles.filter((file) => !manualIncluded.has(file.path));
  const proposals = draft.proposals.map((proposal) => ({
    ...proposal,
    files: proposal.files.filter((path) => !manualExcluded.has(path)),
    message: adjustments.messageOverrides?.[proposal.id] ?? proposal.message,
  })).filter((proposal) => proposal.files.length);
  const manuallyExcluded = excludedFromProposalFiles(draft, manualExcluded);
  const manualProposal = manualIncludedProposal(draft, manualIncluded, adjustments.messageOverrides);
  return {
    excludedFiles: [...excludedFiles, ...manuallyExcluded],
    proposals: manualProposal ? [...proposals, manualProposal] : proposals,
  };
}

export function commitProposalCommands(proposal: CommitProposal): string {
  if (!proposal.files.length) return "";
  return [
    `git add -- ${proposal.files.map(quoteShellArg).join(" ")}`,
    `git commit -m ${quoteShellArg(proposal.message)}`,
  ].join("\n");
}

export function commitPlanCommands(draft: CommitPlanDraft): string {
  return draft.proposals.map(commitProposalCommands).filter(Boolean).join("\n\n");
}

export function commitProposalText(proposal: CommitProposal): string {
  return [
    proposal.message,
    `Files: ${proposal.files.join(", ")}`,
    `Reason: ${proposal.reason}`,
    `Evidence: ${evidenceLabel(proposal.evidenceLevel)}`,
  ].join("\n");
}

function proposalForGroup(group: ProposalGroup, input: CommitPlanDraftInput): CommitProposal {
  const type = proposalType(group, input.fallbackMessage);
  const scope = proposalScope(group.files);
  return {
    confidence: confidenceFor(group, input.riskAssessment),
    evidenceLevel: group.sourceTurnIds.length ? "captured" : "scanned",
    files: group.files.map((file) => file.path),
    id: proposalId(group),
    message: `${type}${scope ? `(${scope})` : ""}: ${proposalSummary(group)}`,
    reason: proposalReason(group),
    sourceTurnIds: group.sourceTurnIds,
    type,
  };
}

function exclusionReason(file: ReviewFile): string | null {
  if (file.decision === "delete_candidate") return "Cleanup candidate requires explicit review before commit.";
  if (file.decision === "exclude_from_commit") return "Review decision excludes this file from the commit plan.";
  if (file.decision === "ignore") return "Ignored by review decision.";
  if (file.status === "untracked") return "Untracked file needs explicit assignment before commit.";
  if (file.group === "debug" || file.group === "temp") return "Debug or temporary file is excluded by default.";
  return null;
}

function proposalType(group: ProposalGroup, fallbackMessage?: string): CommitProposalType {
  if (group.bucket === "docs") return "docs";
  if (group.bucket === "tests") return "test";
  if (group.bucket === "config" || group.bucket === "generated" || group.bucket === "data") return "chore";
  if (fallbackMessage?.startsWith("fix")) return "fix";
  if (group.files.some((file) => file.status === "deleted")) return "fix";
  return group.bucket === "core" ? "feat" : "chore";
}

function proposalScope(files: ReviewFile[]): string | undefined {
  const first = files.find((file) => file.path.startsWith("src/") || file.path.startsWith("src-tauri/") || file.path.startsWith("tests/"));
  const segment = first?.path.split(/[\\/]/).filter(Boolean)[1];
  return segment?.replace(/\.[^.]+$/, "");
}

function proposalSummary(group: ProposalGroup): string {
  if (group.bucket === "tests") return "cover changed behavior";
  if (group.bucket === "docs") return "update documentation";
  if (group.bucket === "config") return "update configuration";
  if (group.bucket === "generated") return "refresh generated artifacts";
  if (group.bucket === "data") return "update data files";
  if (group.bucket === "core") return "update implementation";
  return "review related changes";
}

function proposalReason(group: ProposalGroup): string {
  const source = group.sourceTurnIds.length ? `source Turn${group.sourceTurnIds.length > 1 ? "s" : ""}` : "current file scan";
  return `Grouped by ${source} and ${turnFileGroupLabels[group.bucket]}.`;
}

function confidenceFor(group: ProposalGroup, risk: RiskAssessment): CommitProposalConfidence {
  if (!group.sourceTurnIds.length || risk.level === "high") return "low";
  if (group.sourceTurnIds.length === 1 && group.bucket !== "other") return "high";
  return "medium";
}

function proposalId(group: ProposalGroup): string {
  return `proposal:${primaryTurnId(group.sourceTurnIds)}:${group.bucket}`;
}

function primaryTurnId(ids: string[]) {
  return ids[ids.length - 1] ?? "scan";
}

function mergeIds(first: string[], second: string[]) {
  return [...new Set([...first, ...second])];
}

function excludedFromProposalFiles(draft: CommitPlanDraft, paths: Set<string>): ExcludedFileProposal[] {
  return draft.proposals.flatMap((proposal) => proposal.files
    .filter((path) => paths.has(path))
    .map((path) => ({
      evidenceLevel: "assigned" as const,
      path,
      reason: "Manually excluded from the proposal.",
      sourceTurnIds: proposal.sourceTurnIds,
    })));
}

function manualIncludedProposal(draft: CommitPlanDraft, paths: Set<string>, overrides?: Record<string, string>): CommitProposal | null {
  const included = draft.excludedFiles.filter((file) => paths.has(file.path));
  if (!included.length) return null;
  const id = "proposal:assigned:included";
  return {
    confidence: "low",
    evidenceLevel: "assigned",
    files: included.map((file) => file.path),
    id,
    message: overrides?.[id] ?? "chore: include reviewed files",
    reason: "Manually included after review.",
    sourceTurnIds: mergeIds([], included.flatMap((file) => file.sourceTurnIds)),
    type: "chore",
  };
}

function quoteShellArg(value: string) {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, "\\\"")}"`;
}

function sourceTurnIdsForFile(turns: SessionTurn[], path: string) {
  return turns.filter((turn) => turn.changedFiles.some((file) => file.path === path)).map((turn) => turn.id);
}
