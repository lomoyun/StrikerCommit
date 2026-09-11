import { GitBranch, Workflow } from "lucide-react";
import { useState } from "react";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AsyncStatus, GitBranchCycle } from "../../types/contracts";
import type { V2Data } from "./v2Model";

interface BranchCycleHeaderProps {
  branchCycle: GitBranchCycle | null;
  data: V2Data;
  status?: AsyncStatus;
  text: V2Copy;
  onAssignCycleBase?: (commit: string) => void;
}

export function BranchCycleHeader({ branchCycle, data, onAssignCycleBase, status, text }: BranchCycleHeaderProps) {
  const [baseOverride, setBaseOverride] = useState("");
  const base = branchCycle?.baseCommit ?? data.reviewSession.agentSession.baseCommit;
  const head = branchCycle?.headCommit ?? data.repositoryStatus.head;
  return (
    <header className="rounded-lg border-b border-border bg-panel p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <Workflow className="h-4 w-4 text-accent" />{text.workspace.overview.cycleTitle}
          </div>
          <div className="mt-2 flex min-w-0 items-center gap-2">
            <GitBranch className="h-5 w-5 shrink-0 text-success" />
            <h1 className="truncate text-[22px] leading-[30px] font-semibold">{data.branch}</h1>
            <StatusBadge tone={data.repositoryStatus.isDirty ? "warning" : "success"}>{data.repositoryStatus.isDirty ? text.workspace.overview.dirty : text.workspace.overview.synced}</StatusBadge>
          </div>
        </div>
        <div className="grid min-w-0 grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-lg border border-border bg-subtle px-4 py-3 font-mono text-xs">
          <CommitPoint label={text.workspace.overview.cycleBase} value={base} />
          <span className="text-muted-foreground">→</span>
          <CommitPoint label="HEAD" value={head} align="right" />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        <span>{text.workspace.overview.baseSource}: <strong className="text-foreground">{branchCycle?.baseSource ?? "captured"}</strong></span>
        <span>Upstream: <strong className="font-mono text-foreground">{branchCycle?.upstreamBranch ?? data.gitVisualization?.upstreamBranch ?? text.workspace.overview.noUpstream}</strong></span>
        {status === "loading" ? <span>{text.workspace.overview.resolvingCycle}</span> : null}
      </div>
      {onAssignCycleBase ? <details className="mt-3 text-xs text-muted-foreground"><summary className="cursor-pointer">{text.workspace.overview.overrideBase}</summary><form className="mt-3 flex flex-wrap items-center gap-2 border-t border-border pt-3" onSubmit={(event) => { event.preventDefault(); onAssignCycleBase(baseOverride.trim()); }}>
        <label className="text-xs font-medium text-muted-foreground" htmlFor="cycle-base-override">{text.workspace.overview.overrideBase}</label>
        <input
          className="h-9 min-w-[220px] flex-1 rounded-md border border-border bg-background px-3 font-mono text-xs outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
          id="cycle-base-override"
          onChange={(event) => setBaseOverride(event.target.value)}
          placeholder={text.workspace.overview.overrideBasePlaceholder}
          value={baseOverride}
        />
        <button className="h-9 rounded-md border border-border bg-selected px-3 text-xs font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" disabled={status === "loading"} type="submit">{text.workspace.overview.applyBase}</button>
        {branchCycle?.baseSource === "assigned" ? <button className="h-9 rounded-md px-3 text-xs text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => { setBaseOverride(""); onAssignCycleBase(""); }} type="button">{text.workspace.overview.useAutomaticBase}</button> : null}
      </form></details> : null}
    </header>
  );
}

function CommitPoint({ align, label, value }: { align?: "right"; label: string; value: string }) {
  return <span className={cn("min-w-0", align === "right" && "text-right")}><span className="block text-xs uppercase text-muted-foreground">{label}</span><span className="block truncate font-semibold text-foreground">{value.slice(0, 10)}</span></span>;
}
