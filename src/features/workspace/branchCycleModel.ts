import type {
  BranchCycleAttributionAssignment,
  BranchCycleWorkspaceState,
  FileChange,
  GitBranchCycle,
  RepositoryStatus,
  ReviewSessionShell,
  ReviewSessionSummary,
  SessionTurnShell,
} from "../../types/contracts";
import type { ReviewSession } from "../../types/reviewSession";
import type { CommitProposal } from "./commitProposalModel";
import type { EvidenceLevel } from "./evidenceModel";
import type { FactChainEdge, FactChainGraph, FactChainNode } from "./factChainModel";
import { turnFileGroupFor, turnFileGroupLabels } from "./turnFileGroupingModel";

export type LifecycleState = "complete" | "current" | "blocked" | "pending" | "uncertain";
export type BranchCycleDisclosure = "currentAndExceptions" | "sessionGrouped" | "full";

export interface LifecycleStage {
  id: "branch" | "session" | "turn" | "file" | "commit";
  label: string;
  state: LifecycleState;
  detail: string;
}

export interface BranchCycleViewModel {
  graph: FactChainGraph;
  lifecycle: LifecycleStage[];
  evidence: Record<EvidenceLevel | "unknown", number>;
  warnings: string[];
}

export interface BranchCycleModelInput {
  cycle: GitBranchCycle | null;
  repositoryStatus: RepositoryStatus;
  sessions: ReviewSessionSummary[];
  shellsById: Record<string, ReviewSessionShell>;
  fallbackSession: ReviewSession;
  proposals: CommitProposal[];
  disclosure: BranchCycleDisclosure;
  workspaceState?: BranchCycleWorkspaceState;
}

const stages = ["git", "session", "turn", "file", "commit"] as const;

export function buildBranchCycleModel(input: BranchCycleModelInput): BranchCycleViewModel {
  const nodes = new Map<string, FactChainNode>();
  const edges: FactChainEdge[] = [];
  const branchNode = buildBranchNode(input);
  nodes.set(branchNode.id, branchNode);
  const sessions = sessionsFor(input);
  for (const session of sessions) {
    addSession(nodes, edges, branchNode.id, session.summary, session.shell, input.disclosure);
  }
  addUnattributedFiles(nodes, edges, input.repositoryStatus.changes, sessions, input.workspaceState?.attributionAssignments ?? []);
  addProposals(nodes, edges, input.proposals, input.fallbackSession.id);
  addRecordedCommits(nodes, edges, input.cycle);
  const graph = graphFrom(nodes, edges);
  return {
    graph,
    lifecycle: deriveLifecycle(input, graph),
    evidence: countEvidence(graph, input.cycle, sessions),
    warnings: input.cycle?.warnings ?? ["Branch Cycle query is unavailable; showing captured workspace facts."],
  };
}

interface SessionSource {
  summary: ReviewSessionSummary;
  shell?: ReviewSessionShell;
}

function sessionsFor(input: BranchCycleModelInput): SessionSource[] {
  const matching = input.sessions.filter((session) => session.branch === input.repositoryStatus.branch);
  if (matching.length) {
    return matching.map((summary) => ({ summary, shell: input.shellsById[summary.id] }));
  }
  const session = input.fallbackSession;
  return [{
    summary: {
      id: session.id,
      title: session.agentSession.title,
      status: session.status,
      agentName: session.agentSession.agentName,
      agentSource: "workspace",
      repositoryPath: session.agentSession.repositoryPath,
      branch: session.agentSession.branchAtStart,
      headCommit: session.currentSnapshot.headCommit,
      baseCommit: session.agentSession.baseCommit,
      isDirty: session.currentSnapshot.isDirty,
      fileCount: session.reviewFiles.length,
      additions: session.reviewFiles.reduce((sum, file) => sum + file.additions, 0),
      deletions: session.reviewFiles.reduce((sum, file) => sum + file.deletions, 0),
      turnCount: session.turns.length,
      updatedAt: session.currentSnapshot.capturedAt,
    },
    shell: shellFromFallback(session),
  }];
}

function buildBranchNode(input: BranchCycleModelInput): FactChainNode {
  const cycle = input.cycle;
  const branch = cycle?.branchName ?? input.repositoryStatus.branch;
  const head = cycle?.headCommit ?? input.repositoryStatus.head;
  return {
    column: "git",
    detail: `${shortHash(cycle?.baseCommit)} → ${shortHash(head)}`,
    evidenceLevel: cycle?.baseSource === "assigned" ? "assigned" : cycle ? "known" : "scanned",
    id: `git:${branch}:${head}`,
    kind: "git",
    label: branch,
    target: { view: "changes" },
    truthLayer: "fact",
    weight: Math.max(1, cycle?.commits.length ?? 1),
  };
}

function addSession(
  nodes: Map<string, FactChainNode>,
  edges: FactChainEdge[],
  branchId: string,
  summary: ReviewSessionSummary,
  shell: ReviewSessionShell | undefined,
  disclosure: BranchCycleDisclosure,
) {
  const id = `session:${summary.id}`;
  nodes.set(id, {
    column: "session", detail: `${summary.agentName} · ${summary.status}`, evidenceLevel: "captured",
    id, kind: "session", label: summary.title, target: { sessionId: summary.id, view: "session" },
    truthLayer: "fact", weight: Math.max(1, summary.turnCount),
  });
  edges.push(edge(branchId, id, "contains", "captured", summary.turnCount));
  if (!shell) return;
  const turns = disclosure === "full"
    ? shell.turns
    : disclosure === "sessionGrouped"
      ? shell.turns.slice(-8)
      : visibleTurns(shell.turns);
  for (const turn of turns) addTurn(nodes, edges, id, turn);
}

function addTurn(nodes: Map<string, FactChainNode>, edges: FactChainEdge[], sessionId: string, turn: SessionTurnShell) {
  const id = `turn:${turn.id}`;
  nodes.set(id, {
    column: "turn", detail: turn.assistantMessageSummary, evidenceLevel: "captured", id,
    kind: "turn", label: `Turn ${String(turn.index).padStart(2, "0")}`,
    target: { sessionId: turn.sessionId, turnId: turn.id, view: "session" }, truthLayer: "fact",
    weight: Math.max(1, turn.changedFiles.length),
  });
  edges.push(edge(sessionId, id, "contains", "captured", turn.changedFiles.length));
  for (const file of turn.changedFiles) addTurnFile(nodes, edges, id, turn.sessionId, file);
}

function addTurnFile(
  nodes: Map<string, FactChainNode>,
  edges: FactChainEdge[],
  turnId: string,
  sessionId: string,
  file: Pick<FileChange, "path" | "status" | "additions" | "deletions">,
) {
  const id = `file:${file.path}`;
  const laneId = turnFileGroupFor({ ...file, decision: "pending", group: "task", isBinary: false, role: "unknown" });
  nodes.set(id, {
    column: "file", detail: `${file.status} · ${turnFileGroupLabels[laneId]}`, evidenceLevel: "captured",
    id, kind: "file", label: file.path, laneId, laneLabel: turnFileGroupLabels[laneId],
    target: { filePath: file.path, sessionId, view: "changes" }, truthLayer: "fact",
    weight: Math.max(1, file.additions + file.deletions),
  });
  edges.push(edge(turnId, id, "modified", "captured", file.additions + file.deletions));
}

function visibleTurns(turns: SessionTurnShell[]) {
  const exceptions = turns.filter((turn) => turn.status !== "completed");
  return [...new Map([...exceptions, ...turns.slice(-4)].map((turn) => [turn.id, turn])).values()];
}

function addUnattributedFiles(
  nodes: Map<string, FactChainNode>,
  edges: FactChainEdge[],
  changes: FileChange[],
  sessions: SessionSource[],
  assignments: BranchCycleAttributionAssignment[],
) {
  const explained = new Set(sessions.flatMap(({ shell }) => shell?.turns.flatMap((turn) => turn.changedFiles.map((file) => file.path)) ?? []));
  for (const file of changes.filter((change) => !explained.has(change.path))) {
    const assignment = assignments.find((item) => item.filePath === file.path);
    const id = `file:${file.path}`;
    nodes.set(id, {
      column: "file", detail: `${file.status} · ${assignment ? "Assigned" : "Unattributed"}`,
      evidenceLevel: assignment ? "assigned" : "scanned", id,
      kind: "file", label: file.path, laneId: "other", laneLabel: assignment ? "Assigned" : "Unattributed",
      target: { filePath: file.path, sessionId: assignment?.sessionId, view: "changes" }, truthLayer: "fact",
      weight: Math.max(1, file.additions + file.deletions),
    });
    if (!assignment) continue;
    const sourceId = assignment.turnId && nodes.has(`turn:${assignment.turnId}`)
      ? `turn:${assignment.turnId}`
      : `session:${assignment.sessionId}`;
    if (nodes.has(sourceId)) edges.push(edge(sourceId, id, "modified", "assigned", file.additions + file.deletions));
  }
}

function addProposals(nodes: Map<string, FactChainNode>, edges: FactChainEdge[], proposals: CommitProposal[], sessionId: string) {
  for (const proposal of proposals) {
    const id = `proposal:${proposal.id}`;
    nodes.set(id, {
      column: "commit", detail: `Proposal · ${proposal.confidence} confidence`, evidenceLevel: proposal.evidenceLevel,
      id, kind: "commitProposal", label: proposal.message,
      target: { commitProposalId: proposal.id, sessionId, view: "changes" }, truthLayer: "proposal",
      weight: Math.max(1, proposal.files.length),
    });
    for (const path of proposal.files) {
      if (nodes.has(`file:${path}`)) edges.push(edge(`file:${path}`, id, "proposedFor", proposal.evidenceLevel, 1));
    }
  }
}

function addRecordedCommits(nodes: Map<string, FactChainNode>, edges: FactChainEdge[], cycle: GitBranchCycle | null) {
  for (const commit of cycle?.commits ?? []) {
    const id = `commit:${commit.hash}`;
    nodes.set(id, {
      column: "commit", detail: `Recorded · ${commit.shortHash}`, evidenceLevel: "known", id,
      kind: "commit", label: commit.subject, target: { view: "changes" }, truthLayer: "fact",
      weight: Math.max(1, commit.changedFiles.length),
    });
    for (const path of commit.changedFiles) {
      const fileId = `file:${path}`;
      if (nodes.has(fileId)) edges.push(edge(fileId, id, "modified", "known", 1));
    }
  }
}

function graphFrom(nodes: Map<string, FactChainNode>, edges: FactChainEdge[]): FactChainGraph {
  const values = [...nodes.values()];
  return {
    columns: stages.map((id) => ({ id, label: id === "git" ? "Branch" : `${id[0].toUpperCase()}${id.slice(1)}`, nodeIds: values.filter((node) => node.column === id).map((node) => node.id) })),
    edges,
    nodes: values,
  };
}

function deriveLifecycle(input: BranchCycleModelInput, graph: FactChainGraph): LifecycleStage[] {
  const sessionNodes = graph.nodes.filter((node) => node.kind === "session");
  const turnNodes = graph.nodes.filter((node) => node.kind === "turn");
  const fileNodes = graph.nodes.filter((node) => node.kind === "file");
  const hasFailed = input.sessions.some((session) => session.status.toLowerCase().includes("fail"));
  return [
    stage("branch", input.cycle?.baseSource === "currentHead" ? "uncertain" : "complete", input.cycle ? `${shortHash(input.cycle.baseCommit)} → ${shortHash(input.cycle.headCommit)}` : "Captured workspace"),
    stage("session", hasFailed ? "blocked" : sessionNodes.length ? "current" : "pending", `${sessionNodes.length} sessions`),
    stage("turn", hasFailed ? "blocked" : turnNodes.length ? "current" : sessionNodes.length ? "uncertain" : "pending", `${turnNodes.length} loaded turns`),
    stage("file", fileNodes.length ? "current" : "pending", `${fileNodes.length} affected files`),
    stage("commit", input.proposals.length ? "current" : input.cycle?.commits.length ? "complete" : "pending", `${input.proposals.length} proposals · ${input.cycle?.commits.length ?? 0} recorded`),
  ];
}

function stage(id: LifecycleStage["id"], state: LifecycleState, detail: string): LifecycleStage {
  return { id, label: id[0].toUpperCase() + id.slice(1), state, detail };
}

function countEvidence(graph: FactChainGraph, cycle: GitBranchCycle | null, sessions: SessionSource[]) {
  const counts: Record<EvidenceLevel | "unknown", number> = { known: 0, captured: 0, assigned: 0, scanned: 0, inferred: 0, unknown: 0 };
  for (const item of [...graph.nodes, ...graph.edges]) counts[item.evidenceLevel] += 1;
  counts.unknown = sessions.filter(({ shell }) => !shell).length + (cycle?.commits.length ?? 0);
  return counts;
}

function edge(from: string, to: string, relation: FactChainEdge["relation"], evidenceLevel: EvidenceLevel, weight: number): FactChainEdge {
  return { evidenceLevel, from, id: `${from}->${to}:${relation}`, relation, to, weight: Math.max(1, weight) };
}

function shortHash(value?: string) {
  return value?.slice(0, 7) || "unknown";
}

function shellFromFallback(session: ReviewSession): ReviewSessionShell {
  return {
    id: session.id, status: session.status, createdAt: session.agentSession.startedAt,
    updatedAt: session.currentSnapshot.capturedAt, agentSessionId: session.agentSession.id,
    title: session.agentSession.title, agentName: session.agentSession.agentName, agentSource: "workspace",
    repositoryPath: session.agentSession.repositoryPath, branchAtStart: session.agentSession.branchAtStart,
    baseCommit: session.agentSession.baseCommit, agentStatus: session.agentSession.status,
    startedAt: session.agentSession.startedAt, endedAt: session.agentSession.endedAt,
    beforeSnapshot: session.beforeSnapshot, currentSnapshot: session.currentSnapshot,
    reviewFiles: session.reviewFiles.map((file) => ({ path: file.path, status: file.status, groupName: file.group, role: file.role, decision: file.decision, reason: file.reason, updatedAt: session.currentSnapshot.capturedAt })),
    turns: session.turns.map((turn) => ({
      id: turn.id, sessionId: turn.sessionId, index: turn.index,
      userMessageSummary: turn.userMessageSummary, assistantMessageSummary: turn.assistantMessageSummary,
      startedAt: turn.startedAt, endedAt: turn.endedAt, changedFiles: turn.changedFiles,
      eventCounts: turn.eventCounts, status: turn.status,
    })),
  };
}
