import type { SessionTurn } from "../../types/contracts";
import type { ReviewFile, ReviewSession } from "../../types/reviewSession";
import { evidenceCopy, evidenceLabel, type EvidenceLevel } from "./evidenceModel";
import type { CommitProposal } from "./commitProposalModel";
import type { PartialReviewContext, ReviewContextView } from "./reviewContextModel";
import { turnFileGroupFor, turnFileGroupLabels, type TurnFileGroupId } from "./turnFileGroupingModel";

export type FactChainColumnId = "git" | "session" | "turn" | "file" | "commit";
export type FactChainTruthLayer = "fact" | "derivedView" | "reference" | "annotation" | "proposal" | "commandPlan";

export type FactChainObjectKind =
  | "gitRepository"
  | "gitBranch"
  | "gitCommit"
  | "session"
  | "turn"
  | "file"
  | "diff"
  | "commitProposal"
  | "curatedView"
  | "contextPack"
  | "contextPackItem"
  | "humanNote"
  | "undoPlan";

export type FactChainNodeKind = "git" | "session" | "turn" | "file" | "commit" | "commitProposal";
export type FactChainEdgeRelation = "contains" | "produced" | "modified" | "proposedFor";

export interface FactChainClassification {
  editableByUser: boolean;
  kind: FactChainObjectKind;
  layer: FactChainTruthLayer;
  sourceOfTruth: string;
  userCanEdit: string;
}

export interface FactChainTarget {
  commitProposalId?: string;
  filePath?: string;
  sessionId?: string;
  turnId?: string;
  view: ReviewContextView;
}

export interface FactChainNode {
  column: FactChainColumnId;
  detail?: string;
  evidenceLevel: EvidenceLevel;
  id: string;
  kind: FactChainNodeKind;
  laneId?: TurnFileGroupId;
  laneLabel?: string;
  label: string;
  target?: FactChainTarget;
  truthLayer: FactChainTruthLayer;
  weight: number;
}

export interface FactChainEdge {
  evidenceLevel: EvidenceLevel;
  from: string;
  id: string;
  relation: FactChainEdgeRelation;
  to: string;
  weight: number;
}

export interface FactChainColumn {
  id: FactChainColumnId;
  label: string;
  nodeIds: string[];
}

export interface FactChainGraph {
  columns: FactChainColumn[];
  edges: FactChainEdge[];
  nodes: FactChainNode[];
}

export interface FactChainGraphInput {
  branch: string;
  commitProposals?: CommitProposal[];
  headCommit: string;
  repositoryPath: string;
  session: ReviewSession;
}

export interface EvidenceEdgeStyle {
  description: string;
  label: string;
  lineStyle: "solid" | "thin" | "dashed" | "dotted" | "strong";
  tone: "neutral" | "success" | "warning" | "danger" | "accent";
}

export type FactChainPersistenceOwner = "frontendPreference" | "backendWorkspace" | "backendEvidence" | "derivedDraft";

export interface FactChainPersistenceBoundary {
  examples: string[];
  owner: FactChainPersistenceOwner;
  restores: string;
  sourceOfTruth: string;
}

const columnLabels: Record<FactChainColumnId, string> = {
  commit: "Commit / Proposal",
  file: "File",
  git: "Git",
  session: "Session",
  turn: "Turn",
};

const classificationMap: Record<FactChainObjectKind, FactChainClassification> = {
  commitProposal: {
    editableByUser: true,
    kind: "commitProposal",
    layer: "proposal",
    sourceOfTruth: "Frontend proposal model until a real commit is recorded.",
    userCanEdit: "Message, included files, and exclusion choices as a proposal only.",
  },
  contextPack: {
    editableByUser: true,
    kind: "contextPack",
    layer: "reference",
    sourceOfTruth: "User-created reference set built on immutable Session and Turn facts.",
    userCanEdit: "Order, notes, included references, and export wording.",
  },
  contextPackItem: {
    editableByUser: true,
    kind: "contextPackItem",
    layer: "reference",
    sourceOfTruth: "Reference to Session, Turn, File, Diff, or prompt trace evidence.",
    userCanEdit: "Reference inclusion, ordering, and human note.",
  },
  curatedView: {
    editableByUser: true,
    kind: "curatedView",
    layer: "derivedView",
    sourceOfTruth: "Ordered references to original Session Turns.",
    userCanEdit: "Visibility, order, and annotations; never raw Turn facts.",
  },
  diff: {
    editableByUser: false,
    kind: "diff",
    layer: "fact",
    sourceOfTruth: "Git diff or captured Turn diff snapshot.",
    userCanEdit: "Nothing. Users can only annotate or reference it.",
  },
  file: {
    editableByUser: false,
    kind: "file",
    layer: "fact",
    sourceOfTruth: "Git status, captured snapshot, or persisted Session file record.",
    userCanEdit: "Nothing. Users can only assign decisions or references around it.",
  },
  gitBranch: {
    editableByUser: false,
    kind: "gitBranch",
    layer: "fact",
    sourceOfTruth: "Git repository state or captured workspace snapshot.",
    userCanEdit: "Nothing. Manual assignment creates an Assigned reference, not branch history.",
  },
  gitCommit: {
    editableByUser: false,
    kind: "gitCommit",
    layer: "fact",
    sourceOfTruth: "Git history or product-recorded commit attribution.",
    userCanEdit: "Nothing. Users can create proposals or annotations.",
  },
  gitRepository: {
    editableByUser: false,
    kind: "gitRepository",
    layer: "fact",
    sourceOfTruth: "Repository path and Git metadata.",
    userCanEdit: "Nothing. Users can open or scan a different repository.",
  },
  humanNote: {
    editableByUser: true,
    kind: "humanNote",
    layer: "annotation",
    sourceOfTruth: "User-authored annotation.",
    userCanEdit: "Text and placement.",
  },
  session: {
    editableByUser: false,
    kind: "session",
    layer: "fact",
    sourceOfTruth: "Captured or imported Agent Session record.",
    userCanEdit: "Nothing. Users can create views or references over it.",
  },
  turn: {
    editableByUser: false,
    kind: "turn",
    layer: "fact",
    sourceOfTruth: "Captured or imported Turn record.",
    userCanEdit: "Nothing. Users can hide it from a derived view or reference it.",
  },
  undoPlan: {
    editableByUser: true,
    kind: "undoPlan",
    layer: "commandPlan",
    sourceOfTruth: "Generated command recommendation based on latest Turn evidence.",
    userCanEdit: "Copy or discard the command plan; Git performs real state changes.",
  },
};

const edgeStyles: Record<EvidenceLevel, EvidenceEdgeStyle> = {
  assigned: {
    description: evidenceCopy.assigned.description,
    label: evidenceLabel("assigned"),
    lineStyle: "dashed",
    tone: "warning",
  },
  captured: {
    description: evidenceCopy.captured.description,
    label: evidenceLabel("captured"),
    lineStyle: "solid",
    tone: "accent",
  },
  inferred: {
    description: evidenceCopy.inferred.description,
    label: evidenceLabel("inferred"),
    lineStyle: "dotted",
    tone: "neutral",
  },
  known: {
    description: evidenceCopy.known.description,
    label: evidenceLabel("known"),
    lineStyle: "strong",
    tone: "success",
  },
  scanned: {
    description: evidenceCopy.scanned.description,
    label: evidenceLabel("scanned"),
    lineStyle: "thin",
    tone: "neutral",
  },
};

export const factChainPersistenceBoundaries: Record<FactChainPersistenceOwner, FactChainPersistenceBoundary> = {
  backendEvidence: {
    examples: ["Session snapshots", "Turn records", "Diff snapshots", "Known commit attribution"],
    owner: "backendEvidence",
    restores: "Historical facts and strongest available attribution evidence.",
    sourceOfTruth: "Rust/Tauri persistence and Git history.",
  },
  backendWorkspace: {
    examples: ["Assigned Session branch", "Commit proposal draft", "Curated View draft"],
    owner: "backendWorkspace",
    restores: "User-authored workspace relations that should survive refresh and device changes.",
    sourceOfTruth: "Backend workspace relation tables or commands.",
  },
  derivedDraft: {
    examples: ["Unsaved Context Pack draft", "Undo command preview", "Temporary graph highlight"],
    owner: "derivedDraft",
    restores: "Short-lived planning state only when explicitly persisted by the UI.",
    sourceOfTruth: "Derived from facts plus user draft actions.",
  },
  frontendPreference: {
    examples: ["Panel sizes", "expanded groups", "selected ReviewContext", "theme"],
    owner: "frontendPreference",
    restores: "UI convenience and navigation coordinates.",
    sourceOfTruth: "URL query state or localStorage preferences.",
  },
};

export function classifyFactChainObject(kind: FactChainObjectKind): FactChainClassification {
  return classificationMap[kind];
}

export function evidenceEdgeStyle(level: EvidenceLevel): EvidenceEdgeStyle {
  return edgeStyles[level];
}

export function factTargetToReviewContext(target?: FactChainTarget): PartialReviewContext {
  if (!target) return {};
  return compactContext({
    commitProposalId: target.commitProposalId,
    filePath: target.filePath,
    sessionId: target.sessionId,
    turnId: target.turnId,
    view: target.view,
  });
}

export function buildFactChainGraph(input: FactChainGraphInput): FactChainGraph {
  const nodes = new Map<string, FactChainNode>();
  const edges: FactChainEdge[] = [];
  const gitNode = gitNodeFor(input);
  const sessionNode = sessionNodeFor(input.session);
  nodes.set(gitNode.id, gitNode);
  nodes.set(sessionNode.id, sessionNode);
  edges.push(edge(gitNode.id, sessionNode.id, "contains", "captured", input.session.reviewFiles.length));

  for (const turn of input.session.turns) {
    const turnNode = turnNodeFor(turn);
    nodes.set(turnNode.id, turnNode);
    edges.push(edge(sessionNode.id, turnNode.id, "contains", "captured", Math.max(1, turn.changedFiles.length)));
    for (const changedFile of turn.changedFiles) {
      const reviewFile = input.session.reviewFiles.find((file) => file.path === changedFile.path);
      const fileNode = fileNodeFor(reviewFile ?? changedFile, input.session.id);
      nodes.set(fileNode.id, fileNode);
      edges.push(edge(turnNode.id, fileNode.id, "modified", "captured", fileWeight(changedFile)));
    }
  }

  for (const proposal of input.commitProposals ?? []) {
    const proposalNode = commitProposalNodeFor(proposal, input.session.id);
    nodes.set(proposalNode.id, proposalNode);
    for (const path of proposal.files) {
      const fileNodeId = fileNodeIdFor(path);
      if (!nodes.has(fileNodeId)) {
        nodes.set(fileNodeId, fileNodeFor({ additions: 0, deletions: 0, isBinary: false, path, status: "modified" }, input.session.id));
      }
      edges.push(edge(fileNodeId, proposalNode.id, "proposedFor", proposal.evidenceLevel, 1));
    }
  }

  const nodeList = [...nodes.values()];
  return {
    columns: buildColumns(nodeList),
    edges,
    nodes: nodeList,
  };
}

function buildColumns(nodes: FactChainNode[]): FactChainColumn[] {
  const order: FactChainColumnId[] = ["git", "session", "turn", "file", "commit"];
  return order.map((id) => ({
    id,
    label: columnLabels[id],
    nodeIds: nodes.filter((node) => node.column === id).map((node) => node.id),
  }));
}

function gitNodeFor(input: FactChainGraphInput): FactChainNode {
  return {
    column: "git",
    detail: input.headCommit,
    evidenceLevel: "captured",
    id: `git:${input.branch}:${input.headCommit}`,
    kind: "git",
    label: input.branch,
    target: { view: "changes" },
    truthLayer: "fact",
    weight: 1,
  };
}

function sessionNodeFor(session: ReviewSession): FactChainNode {
  return {
    column: "session",
    detail: session.agentSession.agentName,
    evidenceLevel: "captured",
    id: sessionNodeIdFor(session.id),
    kind: "session",
    label: session.agentSession.title,
    target: { sessionId: session.id, view: "session" },
    truthLayer: "fact",
    weight: Math.max(1, session.turns.length),
  };
}

function turnNodeFor(turn: SessionTurn): FactChainNode {
  return {
    column: "turn",
    detail: turn.assistantMessageSummary,
    evidenceLevel: "captured",
    id: turnNodeIdFor(turn.id),
    kind: "turn",
    label: `Turn ${String(turn.index).padStart(2, "0")}`,
    target: { sessionId: turn.sessionId, turnId: turn.id, view: "session" },
    truthLayer: "fact",
    weight: Math.max(1, turn.changedFiles.length),
  };
}

function fileNodeFor(file: Pick<ReviewFile, "additions" | "deletions" | "path" | "status"> & { isBinary?: boolean }, sessionId: string): FactChainNode {
  const laneId = laneForFile(file);
  return {
    column: "file",
    detail: `${file.status} · ${turnFileGroupLabels[laneId]}`,
    evidenceLevel: "captured",
    id: fileNodeIdFor(file.path),
    kind: "file",
    laneId,
    laneLabel: turnFileGroupLabels[laneId],
    label: file.path,
    target: { filePath: file.path, sessionId, view: "changes" },
    truthLayer: "fact",
    weight: fileWeight(file),
  };
}

function commitProposalNodeFor(proposal: CommitProposal, sessionId: string): FactChainNode {
  return {
    column: "commit",
    detail: `${proposal.confidence} confidence`,
    evidenceLevel: proposal.evidenceLevel,
    id: commitProposalNodeIdFor(proposal.id),
    kind: "commitProposal",
    label: proposal.message,
    target: { commitProposalId: proposal.id, sessionId, view: "changes" },
    truthLayer: "proposal",
    weight: Math.max(1, proposal.files.length),
  };
}

function edge(from: string, to: string, relation: FactChainEdgeRelation, evidenceLevel: EvidenceLevel, weight: number): FactChainEdge {
  return {
    evidenceLevel,
    from,
    id: `${from}->${to}:${relation}`,
    relation,
    to,
    weight: Math.max(1, weight),
  };
}

function fileWeight(file: Pick<ReviewFile, "additions" | "deletions">) {
  return Math.max(1, file.additions + file.deletions);
}

function sessionNodeIdFor(sessionId: string) {
  return `session:${sessionId}`;
}

function turnNodeIdFor(turnId: string) {
  return `turn:${turnId}`;
}

function fileNodeIdFor(path: string) {
  return `file:${path}`;
}

function commitProposalNodeIdFor(proposalId: string) {
  return `proposal:${proposalId}`;
}

function compactContext(context: PartialReviewContext): PartialReviewContext {
  return Object.fromEntries(Object.entries(context).filter(([, value]) => value !== undefined && value !== "")) as PartialReviewContext;
}

function laneForFile(file: Pick<ReviewFile, "additions" | "deletions" | "path" | "status"> & Partial<Pick<ReviewFile, "decision" | "group" | "role">>): TurnFileGroupId {
  if (file.group && file.role && file.decision) return turnFileGroupFor(file as ReviewFile);
  return "other";
}
