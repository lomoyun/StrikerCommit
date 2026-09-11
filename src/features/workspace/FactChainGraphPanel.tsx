import { FileText, GitBranch, GitCommit, GitPullRequest, Users, Workflow } from "lucide-react";
import type { ReactNode } from "react";
import { StatusBadge, type StatusTone } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { PartialReviewContext } from "./reviewContextModel";
import type { FactChainGraph } from "./factChainModel";
import type { FactChainGraphViewColumn, FactChainGraphViewNode } from "./factChainGraphPresenter";
import { buildFactChainGraphView } from "./factChainGraphPresenter";

export type FactChainGlowKind = "assigned" | "proposal" | "turn";

export interface FactChainGlowRequest {
  kind: FactChainGlowKind;
  nodeKey?: string;
}

export type FactChainNodeGlow = "amber" | "teal" | null;

interface FactChainGraphPanelProps {
  graph: FactChainGraph;
  projectName: string;
  selectedCommitProposalId?: string | null;
  selectedFilePath?: string | null;
  selectedTurnId: string;
  text: V2Copy;
  factChainGlow?: FactChainGlowRequest | null;
  onNavigate: (context: PartialReviewContext) => void;
  onInspect?: (node: FactChainGraphViewNode) => void;
}

export function FactChainGraphPanel({
  graph,
  projectName,
  selectedCommitProposalId,
  selectedFilePath,
  selectedTurnId,
  text,
  factChainGlow,
  onNavigate,
  onInspect,
}: FactChainGraphPanelProps) {
  const view = buildFactChainGraphView(graph, {
    commitProposalId: selectedCommitProposalId,
    filePath: selectedFilePath,
    turnId: selectedTurnId === "all" ? null : selectedTurnId,
  });

  return (
    <div className="workspace-scrollbar h-full min-h-0 overflow-auto rounded-lg border border-border bg-panel p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Workflow className="h-4 w-4 text-accent" />
        <h2 className="text-base font-semibold">{text.factChain.title}</h2>
        <span className="text-xs text-muted-foreground">{projectName}</span>
        <span className="ml-auto text-xs text-muted-foreground">{text.factChain.subtitle}</span>
      </div>
      <EvidenceLegend text={text} />
      <div className="mt-3 grid min-w-[900px] grid-cols-[minmax(140px,1fr)_28px_minmax(140px,1fr)_28px_minmax(140px,1fr)_28px_minmax(140px,1fr)_28px_minmax(140px,1fr)] items-stretch gap-2">
        {view.columns.map((column) => (
          <ColumnBlock column={column} factChainGlow={factChainGlow} key={column.id} text={text} onInspect={onInspect} onNavigate={onNavigate} />
        )).flatMap((column, index, columns) => (
          index < columns.length - 1
            ? [column, <EdgeBundleBlock active={view.edgeBundles[index]?.active} dimmed={view.edgeBundles[index]?.dimmed} key={`edge-${index}`} label={view.edgeBundles[index]?.label} />]
            : [column]
        ))}
      </div>
    </div>
  );
}

function glowForNode(node: FactChainGraphViewNode, glow: FactChainGlowRequest | null | undefined): FactChainNodeGlow {
  if (!glow) return null;
  if (glow.kind === "assigned") {
    return node.kind === "file" && node.target?.filePath === glow.nodeKey ? "amber" : null;
  }
  if (glow.kind === "proposal") {
    return node.kind === "commitProposal" ? "teal" : null;
  }
  if (glow.kind === "turn") {
    return node.kind === "turn" && node.target?.turnId === glow.nodeKey ? "teal" : null;
  }
  return null;
}

function nodeGlowClass(glow: FactChainNodeGlow): string {
  if (glow === "amber") {
    return "ring-1 ring-warning/30 border-amber";
  }
  if (glow === "teal") {
    return "ring-1 ring-accent/30 border-accent";
  }
  return "";
}

function ColumnBlock({ column, factChainGlow, text, onInspect, onNavigate }: { column: FactChainGraphViewColumn; factChainGlow?: FactChainGlowRequest | null; text: V2Copy; onInspect?: (node: FactChainGraphViewNode) => void; onNavigate: (context: PartialReviewContext) => void }) {
  const groups = column.id === "file" ? fileLaneGroups(column.nodes) : [{ id: "all", label: column.label, nodes: column.nodes }];
  return (
    <section className="min-w-0 rounded-lg border border-border bg-subtle/60 p-2">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-normal text-muted-foreground">{column.label}</span>
        <StatusBadge className="h-5 px-1.5" dot={false} tone="muted">{column.nodes.length}</StatusBadge>
      </div>
      <div className="space-y-2">
        {column.nodes.length ? groups.map((group) => (
          <details className="group rounded-md border border-border bg-background/60 p-1.5" key={group.id} open={group.id === "all" || group.nodes.some((node) => node.active || node.connected)}>
            {column.id === "file" ? (
              <summary className="mb-1 cursor-pointer list-none text-xs font-medium text-muted-foreground">
                <span>{group.label}</span>
                <span className="ml-2 text-tertiary-foreground">{group.nodes.length}</span>
              </summary>
            ) : null}
            <div className="space-y-2">
              {group.nodes.map((node) => <GraphNodeButton key={node.id} node={node} glow={glowForNode(node, factChainGlow)} onInspect={onInspect} onNavigate={onNavigate} />)}
            </div>
          </details>
        )) : <div className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">{text.factChain.noFacts}</div>}
      </div>
    </section>
  );
}

function GraphNodeButton({ node, glow, onInspect, onNavigate }: { node: FactChainGraphViewNode; glow: FactChainNodeGlow; onInspect?: (node: FactChainGraphViewNode) => void; onNavigate: (context: PartialReviewContext) => void }) {
  const disabled = !Object.keys(node.reviewContext).length;
  return (
    <button
      aria-label={`${node.kind}: ${node.label}. ${node.evidenceLevel} evidence.`}
      className={cn(
        "grid min-h-11 w-full grid-cols-[28px_minmax(0,1fr)] gap-2 rounded-md border bg-background p-2 text-left transition-shadow duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent",
        glow
          ? nodeGlowClass(glow)
          : node.active
            ? "border-accent bg-accent-soft ring-1 ring-accent/20"
            : node.connected
              ? "border-accent/40 bg-accent/5"
              : "border-border hover:border-accent hover:bg-accent/5",
        node.dimmed ? "opacity-35" : "opacity-100",
      )}
      disabled={disabled}
      onClick={() => onNavigate(node.reviewContext)}
      onFocus={() => onInspect?.(node)}
      onMouseEnter={() => onInspect?.(node)}
      type="button"
    >
      <span className={cn("grid h-7 w-7 place-items-center rounded-md border", nodeToneClass(node))}>{nodeIcon(node.kind)}</span>
      <span className="min-w-0">
        <span className={cn("block truncate text-xs font-semibold", (node.kind === "git" || node.kind === "file") && "font-mono")}>{node.label}</span>
        <span className="mt-1 flex items-center gap-1 text-[12px] text-muted-foreground">
          <span className={cn("truncate", node.kind === "git" && "font-mono")}>{node.detail ?? node.kind}</span>
          <span>·</span>
          <span className="font-mono">{node.weight}</span>
        </span>
      </span>
    </button>
  );
}

function EdgeBundleBlock({ active, dimmed, label }: { active?: boolean; dimmed?: boolean; label?: string }) {
  return (
    <div className={cn("flex min-h-[160px] items-center justify-center", dimmed ? "opacity-30" : "opacity-100")} title={label}>
      <div className={cn("h-[2px] w-full border-t-2 transition-colors duration-200", active ? "border-accent " : "border-border")} />
    </div>
  );
}

function EvidenceLegend({ text }: { text: V2Copy }) {
  const items: Array<{ label: string; className: string }> = [
    { label: text.models.evidence.captured.label, className: "border-accent" },
    { label: text.models.evidence.scanned.label, className: "border-muted-foreground border-t" },
    { label: text.models.evidence.assigned.label, className: "border-amber border-dashed" },
    { label: text.models.evidence.inferred.label, className: "border-muted-foreground border-dotted" },
    { label: text.models.evidence.known.label, className: "border-success border-t-2" },
  ];
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
      {items.map((item) => (
        <span className="inline-flex items-center gap-1.5" key={item.label}>
          <span className={cn("w-6 border-t-2", item.className)} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

function nodeIcon(kind: FactChainGraphViewNode["kind"]): ReactNode {
  const className = "h-3.5 w-3.5";
  if (kind === "git") return <GitBranch className={className} />;
  if (kind === "session") return <Users className={className} />;
  if (kind === "turn") return <Workflow className={className} />;
  if (kind === "file") return <FileText className={className} />;
  if (kind === "commitProposal") return <GitPullRequest className={className} />;
  return <GitCommit className={className} />;
}

function nodeToneClass(node: FactChainGraphViewNode) {
  const tone = nodeTone(node);
  return {
    amber: "border-amber/30 bg-amber-soft text-amber",
    danger: "border-danger/30 bg-danger-soft text-danger",
    muted: "border-border bg-muted text-muted-foreground",
    neutral: "border-border bg-muted text-muted-foreground",
    primary: "border-accent/30 bg-accent-soft text-accent",
    purple: "border-purple/20 bg-purple-soft text-purple",
    success: "border-success/30 bg-success-soft text-success",
    warning: "border-warning/30 bg-warning-soft text-warning",
  }[tone];
}

function nodeTone(node: FactChainGraphViewNode): StatusTone {
  if (node.truthLayer === "proposal") return "amber";
  if (node.kind === "git") return "success";
  if (node.kind === "turn") return "primary";
  if (node.kind === "file") return "purple";
  return "neutral";
}

function fileLaneGroups(nodes: FactChainGraphViewNode[]) {
  const groups = new Map<string, { id: string; label: string; nodes: FactChainGraphViewNode[] }>();
  for (const node of nodes) {
    const id = node.laneId ?? "other";
    const group = groups.get(id) ?? { id, label: node.laneLabel ?? "Other", nodes: [] };
    group.nodes.push(node);
    groups.set(id, group);
  }
  return [...groups.values()];
}
