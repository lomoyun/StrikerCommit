import type { AppError, ReviewSessionSummary } from "../../types/contracts";
import type { BranchCycleOverviewProps } from "./BranchCycleOverview";
import type { BranchCycleViewModel, BranchCycleDisclosure } from "./branchCycleModel";
import type { DecisionFinding } from "./branchCycleDecisionModel";
import { BranchCycleDecisionInspector } from "./BranchCycleDecisionInspector";
import { FactChainGraphPanel } from "./FactChainGraphPanel";
import type { FactChainGraphViewNode } from "./factChainGraphPresenter";
import { projectName } from "./workspaceSelectors";

interface BranchCycleCanvasProps {
  disclosure: BranchCycleDisclosure;
  finding: DecisionFinding | null;
  inspectedNode: FactChainGraphViewNode | null;
  matchingSessions: ReviewSessionSummary[];
  model: BranchCycleViewModel;
  overview: BranchCycleOverviewProps;
  proposalCommands: string;
  proposalMessage?: string;
  onAcknowledge: (finding: DecisionFinding, reason: string) => void;
  onAssign: (finding: DecisionFinding, sessionId: string, reason: string) => void;
  onDisclosureChange: (value: BranchCycleDisclosure) => void;
  onEditProposal: (message: string) => void;
  onExclude: (finding: DecisionFinding) => void;
  onInspectNode: (node: FactChainGraphViewNode) => void;
}

export function BranchCycleCanvas(props: BranchCycleCanvasProps) {
  const overview = props.overview;
  return (
    <div className="mt-4 grid min-h-[520px] gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
      <main className="min-w-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <DisclosureControl value={props.disclosure} text={overview.text} onChange={props.onDisclosureChange} />
          <span className="text-xs text-muted-foreground">{overview.text.workspace.overview.currentPathHint}</span>
        </div>
        <FactChainGraphPanel
          graph={props.model.graph} projectName={projectName(overview.data.repositoryPath)}
          selectedCommitProposalId={overview.selectedCommitProposalId} selectedFilePath={overview.selectedFilePath}
          selectedTurnId={overview.selectedTurnId} text={overview.text} factChainGlow={overview.factChainGlow}
          onInspect={props.onInspectNode} onNavigate={overview.onNavigate}
        />
      </main>
      <BranchCycleDecisionInspector
        error={overview.branchCycleError} evidence={props.model.evidence} finding={props.finding}
        inspectedNode={props.inspectedNode} loading={overview.branchCycleStatus === "loading"}
        proposalCommands={props.proposalCommands} proposalMessage={props.proposalMessage}
        sessions={props.matchingSessions} stale={Boolean(overview.workspaceRecord?.stale)}
        text={overview.text} warnings={props.model.warnings}
        shellErrors={Object.values(overview.shellErrorById).filter((error): error is AppError => Boolean(error))}
        workspaceError={overview.workspaceError} workspaceStatus={overview.workspaceStatus}
        onAcknowledge={props.onAcknowledge} onAssign={props.onAssign}
        onEditProposal={props.onEditProposal} onExclude={props.onExclude} onNavigate={overview.onNavigate}
      />
    </div>
  );
}

function DisclosureControl({ value, text, onChange }: {
  value: BranchCycleDisclosure;
  text: BranchCycleOverviewProps["text"];
  onChange: (value: BranchCycleDisclosure) => void;
}) {
  const options: Array<{ id: BranchCycleDisclosure; label: string }> = [
    { id: "currentAndExceptions", label: text.workspace.overview.currentAndExceptions },
    { id: "sessionGrouped", label: text.workspace.overview.sessionGrouped },
    { id: "full", label: text.workspace.overview.fullCycle },
  ];
  return <div aria-label={text.workspace.overview.disclosureMode} className="inline-flex rounded-lg border border-border bg-panel p-1" role="group">{options.map((option) => (
    <button aria-pressed={value === option.id} className={value === option.id ? selectedClass : defaultClass} key={option.id} onClick={() => onChange(option.id)} type="button">{option.label}</button>
  ))}</div>;
}

const selectedClass = "min-h-9 rounded-md bg-selected px-3 py-1.5 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
const defaultClass = "min-h-9 rounded-md px-3 py-1.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent";
