import { useEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent } from "react";
import { ChevronDown, ChevronRight, GitBranch, Route, Search } from "lucide-react";
import { StatusBadge } from "../../components/ui/StatusBadge";
import type { AppError, AsyncStatus, GitBranchRef, GitCommitNode, GitVisualization } from "../../types/contracts";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import { formatEpochDateTime } from "./workspaceSelectors";

interface GitGraphMiniProps {
  git: GitVisualization | null;
  limit?: number;
  text: V2Copy;
  title?: string;
}

export function GitGraphMini({ git, limit = 5, text, title }: GitGraphMiniProps) {
  const commits = git?.recentCommits.slice(0, limit) ?? [];
  const resolvedTitle = title ?? text.gitContext.repositoryGraph;
  return (
    <section className="rounded-lg border border-border bg-subtle p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="inline-flex min-w-0 items-center gap-2">
          <Route className="h-3.5 w-3.5 shrink-0 text-accent" />
          <h3 className="truncate text-sm font-semibold">{resolvedTitle}</h3>
        </div>
        {git ? <StatusBadge tone={git.isDirty ? "warning" : "success"}>{git.isDirty ? text.top.dirty : text.top.clean}</StatusBadge> : null}
      </div>
      {!commits.length ? <p className="rounded border border-border bg-background px-3 py-2 text-xs text-muted-foreground">{text.gitContext.noGitGraph}</p> : null}
      <div className="space-y-1">
        {commits.map((commit, index) => (
          <MiniCommitRow commit={commit} commits={commits} index={index} key={commit.hash} />
        ))}
      </div>
    </section>
  );
}

interface GitTreePanelProps {
  branchLogError?: AppError | null;
  branchLogs?: Record<string, GitCommitNode[]>;
  branchLogStatus?: AsyncStatus;
  git: GitVisualization | null;
  text: V2Copy;
  onLoadBranchLog?: (branchName: string) => void;
  onPreview?: (message: string) => void;
  onSwitchBranch?: (branchName: string) => Promise<void> | void;
}

export function GitTreePanel({ branchLogError, branchLogs, branchLogStatus = "idle", git, text, onLoadBranchLog, onPreview, onSwitchBranch }: GitTreePanelProps) {
  const [branchQuery, setBranchQuery] = useState("");
  const [commitQuery, setCommitQuery] = useState("");
  const [branchHeight, setBranchHeight] = useState(() => readNumberPreference("adw.changes.gitTree.branchHeight", 220));
  const [localOpen, setLocalOpen] = useState(true);
  const [remoteOpen, setRemoteOpen] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<string | null>(() => git ? initialBranch(git) : null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [switchingBranch, setSwitchingBranch] = useState<string | null>(null);
  const dragRef = useRef<{ startHeight: number; startY: number } | null>(null);

  useEffect(() => {
    if (!git) {
      setSelectedBranch(null);
      return;
    }
    if (!git.branches.some((branch) => branch.name === selectedBranch)) {
      setSelectedBranch(initialBranch(git));
    }
  }, [git, selectedBranch]);

  useEffect(() => {
    if (!selectedBranch || !onLoadBranchLog || branchLogs?.[selectedBranch]) return;
    onLoadBranchLog(selectedBranch);
  }, [branchLogs, onLoadBranchLog, selectedBranch]);

  useEffect(() => {
    window.localStorage.setItem("adw.changes.gitTree.branchHeight", String(branchHeight));
  }, [branchHeight]);

  const branches = useMemo(() => filterBranches(git?.branches ?? [], branchQuery), [branchQuery, git?.branches]);
  const selected = git?.branches.find((branch) => branch.name === selectedBranch) ?? git?.branches[0] ?? null;
  const currentBranch = git?.branches.find((branch) => branch.isCurrent) ?? null;
  const canSwitchBranch = Boolean(selected && onSwitchBranch && selected.name !== git?.currentBranch && !selected.isCurrent);
  const commits = useMemo(() => filterCommits(selected ? branchLogs?.[selected.name] ?? git?.recentCommits ?? [] : [], commitQuery), [branchLogs, commitQuery, git?.recentCommits, selected]);
  const loading = Boolean(selected && !branchLogs?.[selected.name] && branchLogStatus === "loading");

  async function switchSelectedBranch() {
    if (!selected || !onSwitchBranch || switchingBranch) return;
    setSwitchError(null);
    setSwitchingBranch(selected.name);

    try {
      await onSwitchBranch(selected.name);
      setSelectedBranch(localBranchNameForSelection(selected.name));
      onPreview?.(`${text.gitContext.switchedTo} ${stripRemotePrefix(selected.name)}`);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : appErrorMessage(cause, text);
      setSwitchError(message);
      onPreview?.(message);
    } finally {
      setSwitchingBranch(null);
    }
  }

  return (
    <aside className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] border-l border-border bg-panel text-xs">
      <div className="border-b border-border p-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="inline-flex min-w-0 items-center gap-2">
            <Route className="h-4 w-4 shrink-0 text-accent" />
            <h2 className="truncate text-base font-semibold">{text.gitContext.gitTree}</h2>
          </div>
          {git ? <StatusBadge tone={git.isDirty ? "warning" : "success"}>{git.isDirty ? text.top.dirty : text.top.clean}</StatusBadge> : null}
        </div>
        <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-background p-2 text-[11px]">
          <GitTreeMetric label={text.gitContext.metricBranch} value={stripRemotePrefix(git?.currentBranch ?? "none")} />
          <GitTreeMetric label={text.gitContext.metricHead} value={git?.headCommit.slice(0, 7) ?? "unknown"} />
          <GitTreeMetric label={text.gitContext.metricAhead} value={String(git?.ahead ?? 0)} />
          <GitTreeMetric label={text.gitContext.metricBehind} value={String(git?.behind ?? 0)} />
        </div>
        {selected ? (
          <div className="mt-2 rounded-md border border-border bg-background p-2">
            <div className="mb-2 flex min-w-0 items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-muted-foreground">{text.gitContext.selectedBranch}</div>
                <div className="truncate font-mono text-[11px] font-medium text-foreground">{stripRemotePrefix(selected.name)}</div>
              </div>
              <StatusBadge dot={false} tone={selected.isCurrent ? "success" : "primary"}>
                {selected.isCurrent ? text.gitContext.current : text.gitContext.preview}
              </StatusBadge>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span className="min-w-0 truncate">
                {text.gitContext.currentLabel} {stripRemotePrefix(currentBranch?.name ?? git?.currentBranch ?? "none")}
              </span>
              {canSwitchBranch ? (
                <button
                  className="shrink-0 rounded-md border border-accent/30 bg-accent-soft px-2 py-1 font-medium text-accent hover:border-accent disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={switchingBranch === selected.name}
                  onClick={() => void switchSelectedBranch()}
                  title={text.gitContext.switchTitle}
                  type="button"
                >
                  {switchingBranch === selected.name ? text.gitContext.switching : text.gitContext.switch}
                </button>
              ) : null}
            </div>
            {switchError ? <p className="mt-2 rounded border border-danger/30 bg-danger-soft px-2 py-1.5 text-[11px] leading-4 text-danger">{switchError}</p> : null}
          </div>
        ) : null}
      </div>
      <div className="grid min-h-0" style={{ gridTemplateRows: `${branchHeight}px 8px minmax(0,1fr)` }}>
        <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] border-b border-border p-3">
          <div className="mb-2 flex h-8 items-center gap-2 rounded-md border border-border bg-background px-2 text-muted-foreground">
            <Search className="h-3.5 w-3.5" />
            <input className="min-w-0 flex-1 bg-transparent outline-none" onChange={(event) => setBranchQuery(event.target.value)} placeholder={text.gitContext.searchBranches} value={branchQuery} />
          </div>
          <div className="workspace-scrollbar min-h-0 overflow-auto">
            {!git ? <p className="rounded border border-border bg-background px-3 py-2 text-muted-foreground">{text.gitContext.openToLoadBranches}</p> : null}
            <BranchGroup branches={branches.filter((branch) => !branch.isRemote)} open={localOpen} selectedBranch={selectedBranch} text={text} title={text.gitContext.local} onOpenChange={setLocalOpen} onSelectBranch={setSelectedBranch} />
            <BranchGroup branches={branches.filter((branch) => branch.isRemote)} open={remoteOpen} selectedBranch={selectedBranch} text={text} title={text.gitContext.remote} onOpenChange={setRemoteOpen} onSelectBranch={setSelectedBranch} />
          </div>
        </div>
        <button
          aria-label={text.gitContext.resizeSections}
          className="group grid cursor-row-resize place-items-center border-y border-transparent bg-background hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          onPointerDown={(event) => startSectionResize(event, branchHeight, dragRef)}
          onPointerMove={(event) => dragSectionResize(event, dragRef, setBranchHeight)}
          onPointerUp={(event) => stopSectionResize(event, dragRef)}
          role="separator"
          title={text.gitContext.resizeSections}
          type="button"
        >
          <span className="h-px w-10 rounded-full bg-border group-hover:bg-accent" />
        </button>
        <div className="grid min-h-0 grid-rows-[38px_minmax(0,1fr)]">
          <div className="flex items-center gap-2 border-b border-border px-3 text-muted-foreground">
            <Search className="h-3.5 w-3.5" />
            <input className="min-w-0 flex-1 bg-transparent outline-none" onChange={(event) => setCommitQuery(event.target.value)} placeholder={text.gitContext.textOrHash} value={commitQuery} />
          </div>
          <div className="workspace-scrollbar min-h-0 overflow-auto p-2">
            {loading ? <p className="rounded border border-border bg-background px-3 py-2 text-muted-foreground">{text.gitContext.loadingBranchLog}</p> : null}
            {branchLogError ? <p className="mb-2 rounded border border-danger/30 bg-danger-soft px-3 py-2 text-danger">{branchLogError.message}</p> : null}
            {commits.map((commit, index) => <TreeCommitRow commit={commit} commits={commits} index={index} key={commit.hash} text={text} />)}
            {!commits.length && !loading ? <p className="rounded border border-border bg-background px-3 py-2 text-muted-foreground">{text.gitContext.noCommits}</p> : null}
          </div>
        </div>
      </div>
    </aside>
  );
}

function BranchGroup({
  branches,
  open,
  selectedBranch,
  text,
  title,
  onOpenChange,
  onSelectBranch,
}: {
  branches: GitBranchRef[];
  open: boolean;
  selectedBranch: string | null;
  text: V2Copy;
  title: string;
  onOpenChange: (open: boolean) => void;
  onSelectBranch: (branch: string) => void;
}) {
  return (
    <section className="mb-2">
      <button className="flex w-full items-center gap-1 rounded px-1 py-1 text-left text-muted-foreground hover:bg-muted" onClick={() => onOpenChange(!open)} type="button">
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        <span className="font-semibold">{title}</span>
        <span className="ml-auto rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]">{branches.length}</span>
      </button>
      {open ? (
        <div className="mt-1 space-y-0.5">
          {branches.map((branch) => (
            <button
              className={cn(
                "grid h-7 w-full grid-cols-[16px_minmax(0,1fr)_auto] items-center gap-1.5 rounded px-1.5 text-left",
                selectedBranch === branch.name ? "bg-accent-soft text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
              key={branch.name}
              onClick={() => onSelectBranch(branch.name)}
              type="button"
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span className="truncate font-mono text-[11px]">{stripRemotePrefix(branch.name)}</span>
              {branch.isCurrent ? <span className="rounded bg-accent/15 px-1 py-0.5 text-[10px] text-accent">{text.gitContext.current}</span> : null}
            </button>
          ))}
          {!branches.length ? <p className="px-2 py-1 text-[11px] text-muted-foreground">{text.gitContext.noBranches}</p> : null}
        </div>
      ) : null}
    </section>
  );
}

function TreeCommitRow({ commit, commits, index, text }: { commit: GitCommitNode; commits: GitCommitNode[]; index: number; text: V2Copy }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className={cn("grid grid-cols-[64px_minmax(0,1fr)] gap-2 rounded-md px-1 hover:bg-muted", expanded ? "min-h-20" : "min-h-9")}>
      <ContinuousTreeGraph commit={commit} commits={commits} index={index} />
      <div className="min-w-0 py-1">
        <button className="grid h-7 w-full grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-1.5 text-left" onClick={() => setExpanded(!expanded)} type="button">
          {expanded ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />}
          <span className="font-mono text-[11px] text-muted-foreground">{commit.shortHash}</span>
          <span className="truncate font-medium text-foreground">{commit.subject}</span>
          {commit.isHead ? <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] text-accent">HEAD</span> : null}
        </button>
        {expanded ? (
          <div className="pb-2 pl-5 text-[11px] text-muted-foreground">
            <div className="mb-1 rounded border border-border bg-background px-2 py-1.5 text-foreground">
              <div className="mb-0.5 text-[10px] uppercase text-muted-foreground">{text.gitContext.commitMessage}</div>
              <p className="whitespace-normal break-words leading-5">{commit.subject}</p>
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate">{commit.author}</span>
              <span className="shrink-0">{formatEpochDateTime(commit.timestamp)}</span>
            </div>
            {commit.refs.length ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {commit.refs.map((ref) => <span className="rounded bg-muted px-1 py-0.5 font-mono text-[10px] text-muted-foreground" key={ref}>{stripRemotePrefix(ref)}</span>)}
              </div>
            ) : null}
            {commit.parentHashes.length ? <div className="mt-1 truncate font-mono">{text.gitContext.parents} {commit.parentHashes.map((hash) => hash.slice(0, 7)).join(", ")}</div> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ContinuousTreeGraph({ commit, commits, index }: { commit: GitCommitNode; commits: GitCommitNode[]; index: number }) {
  const x = railX(commit.colorIndex);
  const parentColors = commit.parentHashes
    .map((hash) => commits.find((candidate) => candidate.hash === hash || candidate.shortHash === hash.slice(0, 7))?.colorIndex)
    .filter((value): value is number => typeof value === "number");
  return (
    <svg aria-hidden="true" className="h-full min-h-9 w-16 self-stretch" preserveAspectRatio="none" viewBox="0 0 64 36">
      {[0, 1, 2].map((rail) => (
        <line key={rail} stroke="hsl(var(--border))" strokeWidth="1" x1={railX(rail)} x2={railX(rail)} y1="0" y2="36" />
      ))}
      {parentColors.map((parentColor, parentIndex) => (
        parentColor === commit.colorIndex ? null : (
          <path
            d={`M ${x} 18 C ${x} 27, ${railX(parentColor)} 27, ${railX(parentColor)} 36`}
            fill="none"
            key={`${parentColor}-${parentIndex}`}
            stroke={graphStroke(parentColor)}
            strokeWidth="2.2"
          />
        )
      ))}
      <line stroke={graphStroke(commit.colorIndex)} strokeWidth="2.2" x1={x} x2={x} y1="0" y2="36" />
      <circle cx={x} cy="18" fill={graphStroke(commit.colorIndex)} r={commit.isHead ? "5.5" : "4.5"} stroke="hsl(var(--background))" strokeWidth="2" />
      {commit.parentHashes.length > 1 ? <circle cx={x + 10} cy="18" fill="hsl(var(--muted-foreground))" r="2.2" /> : null}
      {index === 0 ? <rect fill="hsl(var(--background))" height="8" width="64" x="0" y="0" /> : null}
    </svg>
  );
}

function MiniCommitRow({ commit, commits, index }: { commit: GitCommitNode; commits: GitCommitNode[]; index: number }) {
  return (
    <div className="grid min-h-8 grid-cols-[64px_minmax(0,1fr)] items-center gap-2 text-xs">
      <MiniGraph commit={commit} commits={commits} index={index} />
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-[11px] text-muted-foreground">{commit.shortHash}</span>
          <span className="truncate font-medium text-foreground">{commit.subject}</span>
        </div>
        <div className="mt-0.5 flex min-w-0 items-center gap-2 text-[11px] text-muted-foreground">
          <span className="truncate">{commit.author}</span>
          <span className="shrink-0">{formatEpochDateTime(commit.timestamp)}</span>
        </div>
      </div>
    </div>
  );
}

function MiniGraph({ commit, commits, index }: { commit: GitCommitNode; commits: GitCommitNode[]; index: number }) {
  const x = railX(commit.colorIndex);
  const parentColors = commit.parentHashes
    .map((hash) => commits.find((candidate) => candidate.hash === hash || candidate.shortHash === hash.slice(0, 7))?.colorIndex)
    .filter((value): value is number => typeof value === "number");
  return (
    <svg aria-hidden="true" className="h-8 w-16" viewBox="0 0 64 32">
      {[0, 1, 2].map((rail) => (
        <line key={rail} stroke="hsl(var(--border))" strokeWidth="1" x1={railX(rail)} x2={railX(rail)} y1="0" y2="32" />
      ))}
      {parentColors.map((parentColor, parentIndex) => (
        parentColor === commit.colorIndex ? null : (
          <path
            d={`M ${x} 16 C ${x} 23, ${railX(parentColor)} 23, ${railX(parentColor)} 32`}
            fill="none"
            key={`${parentColor}-${parentIndex}`}
            stroke={graphStroke(parentColor)}
            strokeWidth="2"
          />
        )
      ))}
      {index > 0 ? <line stroke={graphStroke(commit.colorIndex)} strokeWidth="2" x1={x} x2={x} y1="0" y2="16" /> : null}
      <line stroke={graphStroke(commit.colorIndex)} strokeWidth="2" x1={x} x2={x} y1="16" y2="32" />
      <circle className={cn(commit.isHead && "drop-shadow-sm")} cx={x} cy="16" fill={graphStroke(commit.colorIndex)} r={commit.isHead ? "5" : "4"} stroke="hsl(var(--background))" strokeWidth="2" />
      {commit.parentHashes.length > 1 ? <circle cx={x + 9} cy="16" fill="hsl(var(--muted-foreground))" r="2" /> : null}
    </svg>
  );
}

function railX(index: number) {
  return 10 + (index % 3) * 14;
}

function startSectionResize(event: PointerEvent<HTMLButtonElement>, branchHeight: number, dragRef: MutableRefObject<{ startHeight: number; startY: number } | null>) {
  event.currentTarget.setPointerCapture(event.pointerId);
  dragRef.current = { startHeight: branchHeight, startY: event.clientY };
}

function dragSectionResize(
  event: PointerEvent<HTMLButtonElement>,
  dragRef: MutableRefObject<{ startHeight: number; startY: number } | null>,
  setBranchHeight: (height: number) => void,
) {
  const dragState = dragRef.current;
  if (!dragState) return;
  setBranchHeight(clamp(dragState.startHeight + event.clientY - dragState.startY, 120, 420));
}

function stopSectionResize(event: PointerEvent<HTMLButtonElement>, dragRef: MutableRefObject<{ startHeight: number; startY: number } | null>) {
  event.currentTarget.releasePointerCapture(event.pointerId);
  dragRef.current = null;
}

function GitTreeMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <div className="truncate text-muted-foreground">{label}</div>
      <div className="truncate font-mono font-medium text-foreground">{value}</div>
    </div>
  );
}

function initialBranch(git: GitVisualization) {
  return git.branches.find((branch) => branch.isCurrent)?.name ?? git.branches[0]?.name ?? null;
}

function filterBranches(branches: GitBranchRef[], query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return branches;
  return branches.filter((branch) => branch.name.toLowerCase().includes(normalized));
}

function filterCommits(commits: GitCommitNode[], query: string) {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return commits;
  return commits.filter((commit) => commit.subject.toLowerCase().includes(normalized) || commit.hash.toLowerCase().includes(normalized) || commit.shortHash.toLowerCase().includes(normalized));
}

function stripRemotePrefix(value: string) {
  return value.replace(/^remotes\//, "");
}

function localBranchNameForSelection(value: string) {
  const withoutRemotePrefix = stripRemotePrefix(value);
  const originPrefix = "origin/";
  return withoutRemotePrefix.startsWith(originPrefix)
    ? withoutRemotePrefix.slice(originPrefix.length)
    : withoutRemotePrefix;
}

function appErrorMessage(cause: unknown, text: V2Copy) {
  if (cause && typeof cause === "object" && "message" in cause) {
    return String((cause as { message: unknown }).message);
  }
  return text.gitContext.unableToSwitch;
}

function readNumberPreference(key: string, fallback: number) {
  const value = Number(window.localStorage.getItem(key));
  return Number.isFinite(value) ? clamp(value, 120, 420) : fallback;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

function graphStroke(index: number) {
  return [
    "rgb(52, 211, 153)",
    "rgb(56, 189, 248)",
    "rgb(167, 139, 250)",
    "rgb(252, 211, 77)",
    "rgb(248, 113, 113)",
  ][index % 5];
}
