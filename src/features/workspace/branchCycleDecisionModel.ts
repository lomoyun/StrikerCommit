import type { RepositoryStatus, ReviewSessionSummary } from "../../types/contracts";
import type { ReviewSession } from "../../types/reviewSession";
import type { CommitPlanDraft } from "./commitProposalModel";
import type { EvidenceLevel } from "./evidenceModel";
import type { FactChainGraph, FactChainTarget } from "./factChainModel";

export type DecisionRuleId = "unattributedFile" | "failedSession" | "highRisk" | "unplannedFile" | "temporaryFile" | "mixedProposal" | "verificationMissing";
export type DecisionSeverity = "critical" | "high" | "medium" | "info";
export type DecisionActionKind = "navigate" | "assign" | "exclude" | "acknowledge" | "copyCommand" | "editProposal";
export type DecisionEvidenceLevel = EvidenceLevel | "unknown";
export interface DecisionAction { kind: DecisionActionKind; target?: FactChainTarget; }
export interface DecisionFinding {
  actions: DecisionAction[];
  evidenceLevel: DecisionEvidenceLevel;
  evidenceRefs: string[];
  id: string;
  ruleId: DecisionRuleId;
  severity: DecisionSeverity;
  status: "open" | "acknowledged";
  subject: string;
  target?: FactChainTarget;
}
export interface ReadinessCheck { id: DecisionRuleId; status: "passed" | "needsDecision" | "acknowledged"; }
export interface BranchCycleDecisionModel {
  checks: ReadinessCheck[];
  findings: DecisionFinding[];
  readiness: "ready" | "needsDecision";
  topFindings: DecisionFinding[];
}
export interface BranchCycleDecisionInput {
  acknowledgedFindingIds?: string[];
  graph: FactChainGraph;
  repositoryStatus: RepositoryStatus;
  reviewSession: ReviewSession;
  sessions: ReviewSessionSummary[];
  commitDraft: CommitPlanDraft;
}

const severityOrder: Record<DecisionSeverity, number> = { critical: 0, high: 1, medium: 2, info: 3 };

export function buildBranchCycleDecisionModel(input: BranchCycleDecisionInput): BranchCycleDecisionModel {
  const acknowledged = new Set(input.acknowledgedFindingIds ?? []);
  const findings = [
    ...unattributedFindings(input), ...failedSessionFindings(input), ...highRiskFindings(input),
    ...unplannedFileFindings(input), ...temporaryFileFindings(input), ...mixedProposalFindings(input),
    ...verificationFindings(input),
  ].map((item) => ({ ...item, status: acknowledged.has(item.id) ? "acknowledged" as const : "open" as const }))
    .sort((first, second) => severityOrder[first.severity] - severityOrder[second.severity] || first.id.localeCompare(second.id));
  const checks = [...new Set(findings.map((item) => item.ruleId))].map((id): ReadinessCheck => {
    const matching = findings.filter((item) => item.ruleId === id);
    return { id, status: matching.every((item) => item.status === "acknowledged") ? "acknowledged" : "needsDecision" };
  });
  const openFindings = findings.filter((item) => item.status === "open");
  return { checks, findings, readiness: openFindings.length ? "needsDecision" : "ready", topFindings: openFindings.slice(0, 3) };
}

function unattributedFindings(input: BranchCycleDecisionInput): DecisionFindingDraft[] {
  const attributed = new Set(input.graph.edges.filter((edge) => edge.to.startsWith("file:")).map((edge) => edge.to));
  return input.graph.nodes.filter((node) => node.kind === "file" && !attributed.has(node.id)).map((node) => finding({
    actions: ["assign", "exclude", "navigate"], evidenceLevel: node.evidenceLevel, evidenceRefs: [node.id],
    id: "unattributed:" + node.label, ruleId: "unattributedFile", severity: "high", subject: node.label, target: node.target,
  }));
}

function failedSessionFindings(input: BranchCycleDecisionInput): DecisionFindingDraft[] {
  return input.sessions.filter((session) => session.status.toLowerCase().includes("fail")).map((session) => finding({
    actions: ["navigate", "acknowledge"], evidenceLevel: "captured", evidenceRefs: ["session:" + session.id],
    id: "failed-session:" + session.id, ruleId: "failedSession", severity: "critical", subject: session.title,
    target: { sessionId: session.id, view: "session" },
  }));
}

function highRiskFindings(input: BranchCycleDecisionInput): DecisionFindingDraft[] {
  if (input.reviewSession.riskAssessment.level !== "high") return [];
  return [finding({
    actions: ["navigate", "acknowledge"], evidenceLevel: "inferred",
    evidenceRefs: input.reviewSession.riskAssessment.reasons.flatMap((reason) => reason.relatedFiles),
    id: "high-risk:branch-cycle", ruleId: "highRisk", severity: "high",
    subject: "Risk score " + input.reviewSession.riskAssessment.score, target: { view: "changes" },
  })];
}

function unplannedFileFindings(input: BranchCycleDecisionInput): DecisionFindingDraft[] {
  const planned = new Set([...input.commitDraft.proposals.flatMap((proposal) => proposal.files), ...input.commitDraft.excludedFiles.map((file) => file.path)]);
  return input.repositoryStatus.changes.filter((file) => !planned.has(file.path)).map((file) => finding({
    actions: ["exclude", "navigate"], evidenceLevel: "scanned", evidenceRefs: ["file:" + file.path],
    id: "unplanned:" + file.path, ruleId: "unplannedFile", severity: "high", subject: file.path,
    target: { filePath: file.path, view: "changes" },
  }));
}

function temporaryFileFindings(input: BranchCycleDecisionInput): DecisionFindingDraft[] {
  const excluded = new Set(input.commitDraft.excludedFiles.map((file) => file.path));
  return input.reviewSession.reviewFiles.filter((file) => (file.group === "debug" || file.group === "temp") && !excluded.has(file.path)).map((file) => finding({
    actions: ["exclude", "navigate"], evidenceLevel: "scanned", evidenceRefs: ["file:" + file.path],
    id: "temporary:" + file.path, ruleId: "temporaryFile", severity: "medium", subject: file.path,
    target: { filePath: file.path, view: "changes" },
  }));
}

function mixedProposalFindings(input: BranchCycleDecisionInput): DecisionFindingDraft[] {
  const roles = new Map(input.reviewSession.reviewFiles.map((file) => [file.path, file.role]));
  return input.commitDraft.proposals.filter((proposal) => new Set(proposal.files.map((path) => roles.get(path) ?? "unknown")).size > 2).map((proposal) => finding({
    actions: ["navigate", "editProposal", "copyCommand"], evidenceLevel: proposal.evidenceLevel, evidenceRefs: proposal.sourceTurnIds,
    id: "mixed-proposal:" + proposal.id, ruleId: "mixedProposal", severity: "medium", subject: proposal.message,
    target: { commitProposalId: proposal.id, sessionId: input.reviewSession.id, view: "changes" },
  }));
}

function verificationFindings(input: BranchCycleDecisionInput): DecisionFindingDraft[] {
  if (!input.reviewSession.riskAssessment.suggestedVerification.length || hasSuccessfulVerification(input.reviewSession)) return [];
  return [finding({
    actions: ["navigate", "acknowledge"], evidenceLevel: "unknown",
    evidenceRefs: input.reviewSession.riskAssessment.suggestedVerification, id: "verification:missing",
    ruleId: "verificationMissing", severity: "high",
    subject: input.reviewSession.riskAssessment.suggestedVerification.join(" / "),
    target: { sessionId: input.reviewSession.id, view: "session" },
  })];
}

function hasSuccessfulVerification(session: ReviewSession) {
  const commands = [...session.agentSession.commands, ...session.turns.flatMap((turn) => turn.commands)];
  const markers = [" test", "check", "lint", "build", "pytest"];
  return commands.some(({ command, status }) => {
    const normalized = " " + command.toLowerCase();
    return status === "success" && markers.some((marker) => normalized.includes(marker));
  });
}

type DecisionFindingDraft = Omit<DecisionFinding, "status">;
function finding(input: Omit<DecisionFindingDraft, "actions"> & { actions: DecisionActionKind[] }): DecisionFindingDraft {
  return { ...input, actions: input.actions.map((kind) => ({ kind, target: kind === "navigate" ? input.target : undefined })) };
}
