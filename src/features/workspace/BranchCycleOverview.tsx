import { Layers3, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type {
  AppError,
  AsyncStatus,
  BranchCycleWorkspaceRecord,
  BranchCycleWorkspaceState,
  GitBranchCycle,
  ReviewSessionShell,
  ReviewSessionSummary,
} from "../../types/contracts";
import { buildBranchCycleModel, type BranchCycleDisclosure, type LifecycleState } from "./branchCycleModel";
import { commitProposalCommands } from "./commitProposalModel";
import { branchCycleWorkspaceActions } from "./branchCycleWorkspaceActions";
import { BranchCycleDecisionSummary } from "./BranchCycleDecisionSummary";
import { BranchCycleHeader } from "./BranchCycleHeader";
import { BranchCycleCanvas } from "./BranchCycleCanvas";
import type { FactChainGlowRequest } from "./FactChainGraphPanel";
import type { FactChainGraphViewNode } from "./factChainGraphPresenter";
import type { PartialReviewContext } from "./reviewContextModel";
import { useBranchCycleOverviewModel } from "./useBranchCycleOverviewModel";
import type { V2Data } from "./v2Model";

export interface BranchCycleOverviewProps {
  branchCycle: GitBranchCycle | null;
  branchCycleError?: AppError | null;
  branchCycleStatus?: AsyncStatus;
  workspaceRecord?: BranchCycleWorkspaceRecord | null;
  workspaceStatus?: AsyncStatus;
  workspaceError?: AppError | null;
  data: V2Data;
  factChainGlow?: FactChainGlowRequest | null;
  reviewSessions: ReviewSessionSummary[];
  selectedCommitProposalId?: string | null;
  selectedFilePath?: string | null;
  selectedTurnId: string;
  sessionShellById: Record<string, ReviewSessionShell>;
  shellErrorById: Record<string, AppError | null>;
  shellStatusById: Record<string, AsyncStatus>;
  text: V2Copy;
  onLoadSessionShell: (sessionId: string) => void;
  onAssignCycleBase?: (commit: string) => void;
  onSaveWorkspace?: (state: BranchCycleWorkspaceState) => Promise<void>;
  onNavigate: (context: PartialReviewContext) => void;
}

export function BranchCycleOverview(props: BranchCycleOverviewProps) {
  const [disclosure, setDisclosure] = useState<BranchCycleDisclosure>("currentAndExceptions");
  const [inspectedNode, setInspectedNode] = useState<FactChainGraphViewNode | null>(null);
  const [inspectedFindingId, setInspectedFindingId] = useState<string | null>(null);
  const { commitDraft, decision, matchingSessions, model, workspaceState } = useBranchCycleOverviewModel({
    branchCycle: props.branchCycle,
    data: props.data,
    disclosure,
    reviewSessions: props.reviewSessions,
    sessionShellById: props.sessionShellById,
    shellStatusById: props.shellStatusById,
    workspaceRecord: props.workspaceRecord,
    onLoadSessionShell: props.onLoadSessionShell,
  });
  const inspectedFinding = decision.findings.find((item) => item.id === inspectedFindingId) ?? null;
  const inspectedProposalId = inspectedFinding?.target?.commitProposalId ?? inspectedNode?.target?.commitProposalId;
  const inspectedProposal = inspectedProposalId
    ? commitDraft.proposals.find((item) => item.id === inspectedProposalId)
    : undefined;
  const proposalCommands = inspectedProposal ? commitProposalCommands(inspectedProposal) : "";
  const actions = branchCycleWorkspaceActions(workspaceState, props.onSaveWorkspace);

  return (
    <section className="workspace-scrollbar h-full min-h-0 overflow-auto bg-background p-4">
      <BranchCycleHeader branchCycle={props.branchCycle} data={props.data} status={props.branchCycleStatus} text={props.text} onAssignCycleBase={props.onAssignCycleBase} />
      <BranchCycleDecisionSummary decision={decision} text={props.text} onInspect={(finding) => { setInspectedFindingId(finding.id); setInspectedNode(null); }} />
      <DualProgress model={model} text={props.text} />
      <BranchCycleCanvas
        disclosure={disclosure} finding={inspectedFinding} inspectedNode={inspectedNode}
        matchingSessions={matchingSessions} model={model} overview={props}
        proposalCommands={proposalCommands} proposalMessage={inspectedProposal?.message}
        onAcknowledge={(finding, reason) => { actions.acknowledge(finding, reason); setInspectedFindingId(null); }}
        onAssign={actions.assign} onDisclosureChange={setDisclosure}
        onEditProposal={(message) => actions.editProposal(inspectedProposal, message)}
        onExclude={actions.exclude}
        onInspectNode={(node) => { setInspectedNode(node); setInspectedFindingId(null); }}
      />
    </section>
  );
}

function DualProgress({ model, text }: { model: ReturnType<typeof buildBranchCycleModel>; text: V2Copy }) {
  return (
    <section className="mt-4 grid gap-3 rounded-lg border border-border bg-panel p-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div><div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Layers3 className="h-4 w-4 text-accent" />{text.workspace.overview.lifecycleProgress}</div><div className="grid grid-cols-5 gap-2">{model.lifecycle.map((item) => <LifecycleItem key={item.id} {...item} />)}</div></div>
      <div><div className="mb-3 flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-success" />{text.workspace.overview.evidenceClosure}</div><div className="grid grid-cols-3 gap-2 text-xs">{Object.entries(model.evidence).map(([level, count]) => <div className="rounded-md border border-border bg-subtle px-2 py-1.5" key={level}><span className="capitalize text-muted-foreground">{level}</span><strong className="float-right font-mono">{count}</strong></div>)}</div></div>
    </section>
  );
}

function LifecycleItem({ label, state, detail }: { label: string; state: LifecycleState; detail: string }) {
  return <div className={cn("min-w-0 rounded-lg border p-2", lifecycleClass(state))}><div className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-current" /><span className="truncate text-xs font-semibold">{label}</span></div><div className="mt-1 truncate text-xs text-muted-foreground">{detail}</div><div className="mt-1 text-xs uppercase tracking-wide">{state}</div></div>;
}

function lifecycleClass(state: LifecycleState) {
  if (state === "complete") return "border-success/30 bg-panel text-success";
  if (state === "current") return "border-accent/40 bg-panel text-accent";
  if (state === "blocked") return "border-danger/40 bg-danger-soft text-danger";
  if (state === "uncertain") return "border-warning/40 bg-warning-soft text-warning";
  return "border-border bg-subtle text-muted-foreground";
}
