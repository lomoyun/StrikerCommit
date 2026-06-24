import { FileText, GitBranch, GitCommit, GitPullRequest, ShieldAlert, Users, Workflow } from "lucide-react";
import type { ReactNode } from "react";
import { StatusBadge, type StatusTone } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { PartialReviewContext } from "./reviewContextModel";
import type { FactChainGraph } from "./factChainModel";
import type { FactChainGraphViewColumn, FactChainGraphViewNode } from "./factChainGraphPresenter";
import { buildFactChainGraphView } from "./factChainGraphPresenter";

interface FactChainGraphPanelProps {
  graph: FactChainGraph;
  projectName: string;
  selectedCommitProposalId?: string | null;
  selectedFilePath?: string | null;
  selectedTurnId: string;
  text: V2Copy;
  onNavigate: (context: PartialReviewContext) => void;
}

export function FactChainGraphPanel({
  graph,
  projectName,
  selectedCommitProposalId,
  selectedFilePath,
  selectedTurnId,
  text,
  onNavigate,
}: FactChainGraphPanelProps) {
  const view = buildFactChainGraphView(graph, {
    commitProposalId: selectedCommitProposalId,
    filePath: selectedFilePath,
    turnId: selectedTurnId === "all" ? null : selectedTurnId,
  });

  return (
    <div className="workspace-scrollbar h-full min-h-0 overflow-auto rounded-xl border border-border bg-panel p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <ShieldAlert className="h-4 w-4 text-accent" />
        <h2 className="text-base font-semibold">{text.factChain.title}</h2>
        <span className="text-xs text-muted-foreground">{projectName}</span>
        <span className="ml-auto text-xs text-muted-foreground">{text.factChain.subtitle}</span>
      </div>
      <EvidenceLegend text={text} />
      <div className="mt-3 grid min-w-[1080px] grid-cols-[1fr_44px_1fr_44px_1fr_44px_1fr_44px_1fr] items-stretch gap-2">
        {view.columns.map((column) => (
          <ColumnBlock column={column} key={column.id} text={text} onNavigate={onNavigate} />
        )).flatMap((column, index, columns) => (
          index < columns.length - 1
            ? [column, <EdgeBundleBlock active={view.edgeBundles[index]?.active} dimmed={view.edgeBundles[index]?.dimmed} key={`edge-${index}`} label={view.edgeBundles[index]?.label} />]
            : [column]
        ))}
      </div>
    </div>
  );
}

function ColumnBlock({ column, text, onNavigate }: { column: FactChainGraphViewColumn; text: V2Copy; onNavigate: (context: PartialReviewContext) => void }) {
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
              {group.nodes.map((node) => <GraphNodeButton key={node.id} node={node} onNavigate={onNavigate} />)}
            </div>
          </details>
        )) : <div className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">{text.factChain.noFacts}</div>}
      </div>
    </section>
  );
}

function GraphNodeButton({ node, onNavigate }: { node: FactChainGraphViewNode; onNavigate: (context: PartialReviewContext) => void }) {
  const disabled = !Object.keys(node.reviewContext).length;
  return (
    <button
      className={cn(
        "grid w-full grid-cols-[28px_minmax(0,1fr)] gap-2 rounded-md border bg-background p-2 text-left transition",
        node.active ? "border-accent bg-accent/10 shadow-[0_0_0_1px_hsl(var(--accent)/0.16)]" : "border-border hover:border-accent hover:bg-accent/5",
        node.dimmed ? "opacity-35" : "opacity-100",
      )}
      disabled={disabled}
      onClick={() => onNavigate(node.reviewContext)}
      type="button"
    >
      <span className={cn("grid h-7 w-7 place-items-center rounded-md border", nodeToneClass(node))}>{nodeIcon(node.kind)}</span>
      <span className="min-w-0">
        <span className="block truncate text-xs font-semibold">{node.label}</span>
        <span className="mt-1 flex items-center gap-1 text-[12px] text-muted-foreground">
          <span className="truncate">{node.detail ?? node.kind}</span>
          <span>·</span>
          <span>{node.weight}</span>
        </span>
      </span>
    </button>
  );
}

function EdgeBundleBlock({ active, dimmed, label }: { active?: boolean; dimmed?: boolean; label?: string }) {
  return (
    <div className={cn("flex min-h-[160px] items-center justify-center", dimmed ? "opacity-30" : "opacity-100")} title={label}>
      <div className={cn("h-[2px] w-full border-t-2", active ? "border-accent" : "border-border")} />
    </div>
  );
}

function EvidenceLegend({ text }: { text: V2Copy }) {
  const items: Array<{ label: string; className: string }> = [
    { label: text.models.evidence.captured.label, className: "border-accent" },
    { label: text.models.evidence.scanned.label, className: "border-muted-foreground border-t" },
    { label: text.models.evidence.assigned.label, className: "border-warning border-dashed" },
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
    danger: "border-danger/30 bg-danger/10 text-danger",
    muted: "border-border bg-muted text-muted-foreground",
    neutral: "border-border bg-muted text-muted-foreground",
    primary: "border-accent/30 bg-accent/10 text-accent",
    purple: "border-violet-500/30 bg-violet-500/10 text-violet-500",
    success: "border-success/30 bg-success/10 text-success",
    warning: "border-warning/30 bg-warning/10 text-warning",
  }[tone];
}

function nodeTone(node: FactChainGraphViewNode): StatusTone {
  if (node.truthLayer === "proposal") return "warning";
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
