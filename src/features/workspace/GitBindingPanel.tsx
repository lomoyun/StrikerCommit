import { useEffect, useMemo, useState } from "react";
import { GitBranch, RotateCcw } from "lucide-react";
import { StatusBadge, type StatusTone } from "../../components/ui/StatusBadge";
import type { GitBranchRef } from "../../types/contracts";
import { cn } from "../../lib/formatting/cn";
import { evidenceCopy } from "./evidenceModel";
import {
  gitBindingForSession,
  type GitBindingSessionLike,
  readManualBranchBinding,
  type GitBranchBindingOverride,
  writeManualBranchBinding,
} from "./gitBindingModel";
import { shortCommit } from "./workspaceSelectors";

interface GitBindingPanelProps {
  branches?: GitBranchRef[];
  className?: string;
  session: GitBindingSessionLike & { id: string };
}

export function GitBindingPanel({ branches = [], className, session }: GitBindingPanelProps) {
  const [override, setOverride] = useState<GitBranchBindingOverride | null>(() => readManualBranchBinding(session.id));
  const branchOptions = useMemo(() => buildBranchOptions(branches, session.currentSnapshot.branch), [branches, session.currentSnapshot.branch]);
  const binding = gitBindingForSession(session, override);
  const tone = bindingTone(binding.strength);
  const evidence = evidenceCopy[binding.evidenceLevel];

  useEffect(() => {
    setOverride(readManualBranchBinding(session.id));
  }, [session.id]);

  function changeBranch(branch: string) {
    if (!branch) {
      writeManualBranchBinding(session.id, null);
      setOverride(null);
      return;
    }
    const selected = branchOptions.find((item) => item.name === branch);
    const next = {
      branch,
      headCommit: selected?.shortCommit,
      updatedAt: currentEpochSeconds(),
    };
    writeManualBranchBinding(session.id, next);
    setOverride(next);
  }

  return (
    <section className={cn("rounded-md border px-3 py-2 text-xs", tone.panel, className)}>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <GitBranch className="h-3.5 w-3.5 shrink-0" />
          <span className="font-semibold text-foreground">Git Evidence</span>
          <StatusBadge tone={tone.badge}>{binding.confidenceLabel}</StatusBadge>
        </div>
        {override ? (
          <button
            className="inline-flex h-6 items-center gap-1 rounded border border-border bg-background px-2 text-[11px] text-muted-foreground hover:text-foreground"
            onClick={() => changeBranch("")}
            type="button"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        ) : null}
      </div>
      <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px]">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="font-medium text-foreground">{binding.captureSource}</span>
            <span className="truncate font-mono text-muted-foreground">{binding.branch} / {shortCommit(binding.headCommit)}</span>
          </div>
          <p className="leading-5 text-muted-foreground">{binding.description}</p>
          <p className="mt-1 leading-5 text-muted-foreground">
            <span className="font-medium text-foreground">{evidence.label} proves:</span> {evidence.proves}
          </p>
        </div>
        <label className="min-w-0">
          <span className="mb-1 block text-[11px] text-muted-foreground">Assigned branch</span>
          <select
            className="h-8 w-full rounded-md border border-border bg-background px-2 text-xs text-foreground outline-none focus:ring-2 focus:ring-accent"
            onChange={(event) => changeBranch(event.target.value)}
            value={override?.branch ?? ""}
          >
            <option value="">Use captured/scanned branch</option>
            {branchOptions.map((branch) => (
              <option key={branch.name} value={branch.name}>
                {branchLabel(branch)}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  );
}

function buildBranchOptions(branches: GitBranchRef[], capturedBranch: string) {
  const options = new Map<string, GitBranchRef>();
  options.set(capturedBranch, {
    colorIndex: 0,
    isCurrent: true,
    isRemote: false,
    name: capturedBranch,
    shortCommit: "",
  });
  for (const branch of branches) {
    options.set(branch.name, branch);
  }
  return [...options.values()].sort((first, second) => Number(second.isCurrent) - Number(first.isCurrent) || first.name.localeCompare(second.name));
}

function branchLabel(branch: GitBranchRef) {
  const parts = [branch.name.replace(/^remotes\//, ""), branch.shortCommit ? shortCommit(branch.shortCommit) : ""].filter(Boolean);
  return branch.isCurrent ? `${parts.join(" · ")} · current` : parts.join(" · ");
}

function bindingTone(strength: string): { badge: StatusTone; panel: string } {
  if (strength === "manual") return { badge: "primary", panel: "border-accent/30 bg-accent/10" };
  if (strength === "captured") return { badge: "success", panel: "border-success/30 bg-success/10" };
  return { badge: "warning", panel: "border-warning/30 bg-warning/10" };
}

function currentEpochSeconds() {
  return Math.floor(Date.now() / 1000).toString();
}
