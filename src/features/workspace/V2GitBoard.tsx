import { useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, GitBranch, Search } from "lucide-react";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AppError, AsyncStatus, FileChange, GitBranchRef, GitCommitNode, GitVisualization } from "../../types/contracts";
import type { V2Data } from "./v2Model";

interface GitBoardProps {
  data: V2Data;
  branchLogs?: Record<string, GitCommitNode[]>;
  branchLogStatus?: AsyncStatus;
  branchLogError?: AppError | null;
  text: V2Copy;
  onLoadBranchLog?: (branchName: string) => void;
  onSelectFile: (change: FileChange) => void;
}

export function GitBoard({ branchLogError, branchLogs, branchLogStatus = "idle", data, text, onLoadBranchLog }: GitBoardProps) {
  const git = data.gitVisualization;
  const [selectedBranch, setSelectedBranch] = useState<string | null>(() => git ? initialBranch(git) : null);

  useEffect(() => {
    if (git && !git.branches.some((branch) => branch.name === selectedBranch)) {
      setSelectedBranch(initialBranch(git));
    }
  }, [git, selectedBranch]);

  useEffect(() => {
    if (!selectedBranch || !onLoadBranchLog || branchLogs?.[selectedBranch]) {
      return;
    }

    onLoadBranchLog(selectedBranch);
  }, [branchLogs, onLoadBranchLog, selectedBranch]);

  if (!git) {
    return (
      <section className="flex min-w-0 items-center justify-center bg-background p-8 text-sm text-muted-foreground">
        {text.gitBoard.openToLoadLog}
      </section>
    );
  }

  return (
    <section className="grid min-w-0 grid-rows-[40px_minmax(0,1fr)] bg-background">
      <GitTabs text={text} />
      <div className="grid min-h-0 grid-cols-[300px_minmax(0,1fr)]">
        <BranchSidebar git={git} selectedBranch={selectedBranch} text={text} onSelectBranch={setSelectedBranch} />
        <LogWorkspace
          branchLogError={branchLogError}
          branchLogStatus={branchLogStatus}
          branchLogs={branchLogs}
          git={git}
          selectedBranch={selectedBranch}
          text={text}
        />
      </div>
    </section>
  );
}

function GitTabs({ text }: { text: V2Copy }) {
  return (
    <div className="flex items-center border-b border-border bg-panel text-xs">
      <span className="flex h-full items-center border-r border-border px-4 font-semibold text-foreground">{text.gitBoard.tabGit}</span>
      <span className="flex h-full items-center border-r border-border border-b-2 border-accent px-4 text-foreground">{text.gitBoard.tabLog}</span>
      <span className="flex h-full items-center border-r border-border px-4 text-muted-foreground">{text.gitBoard.tabConsole}</span>
    </div>
  );
}

function BranchSidebar({
  git,
  selectedBranch,
  text,
  onSelectBranch,
}: {
  git: GitVisualization;
  selectedBranch: string | null;
  text: V2Copy;
  onSelectBranch: (branch: string) => void;
}) {
  const [query, setQuery] = useState("");
  const branches = useMemo(() => filterBranches(git.branches, query), [git.branches, query]);

  return (
    <aside className="grid min-h-0 grid-rows-[40px_minmax(0,1fr)] border-r border-border bg-panel">
      <div className="flex items-center gap-2 border-b border-border px-3 text-xs text-muted-foreground">
        <Search className="h-3.5 w-3.5" />
        <input
          className="h-7 min-w-0 flex-1 bg-transparent outline-none"
          onChange={(event) => setQuery(event.target.value)}
          placeholder={text.gitBoard.searchBranches}
          value={query}
        />
      </div>
      <div className="min-h-0 overflow-auto p-2">
        {!branches.length ? (
          <p className="rounded border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
            {text.gitBoard.noBranchesLoaded}
          </p>
        ) : null}
        <BranchGroup
          branches={branches.filter((branch) => !branch.isRemote)}
          selectedBranch={selectedBranch}
          text={text}
          title={text.gitBoard.local}
          onSelect={onSelectBranch}
        />
        <BranchGroup
          branches={branches.filter((branch) => branch.isRemote)}
          selectedBranch={selectedBranch}
          text={text}
          title={text.gitBoard.remote}
          onSelect={onSelectBranch}
        />
      </div>
    </aside>
  );
}

function BranchGroup({
  branches,
  selectedBranch,
  text,
  title,
  onSelect,
}: {
  branches: GitBranchRef[];
  selectedBranch: string | null;
  text: V2Copy;
  title: string;
  onSelect: (name: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);

  return (
    <div className="mb-3">
      <button className="mb-1 flex w-full items-center gap-1 px-1 py-1 text-left text-xs text-muted-foreground" onClick={() => setExpanded(!expanded)} type="button">
        {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        {title}
      </button>
      {expanded ? (
        <div className="space-y-0.5">
          {branches.map((branch) => (
            <button
              className={cn(
                "grid h-8 w-full grid-cols-[18px_minmax(0,1fr)_auto] items-center gap-2 rounded px-2 text-left text-xs",
                selectedBranch === branch.name ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
              key={branch.name}
              onClick={() => onSelect(branch.name)}
              type="button"
            >
              <GitBranch className="h-3.5 w-3.5" />
              <span className="truncate font-mono">{stripRemotePrefix(branch.name)}</span>
              {branch.isCurrent ? <span className="rounded bg-accent/15 px-1.5 py-0.5 text-[10px] text-accent">{text.gitBoard.current}</span> : null}
            </button>
          ))}
          {!branches.length ? <p className="px-2 py-1 text-xs text-muted-foreground">{text.gitBoard.noBranches}</p> : null}
        </div>
      ) : null}
    </div>
  );
}

function LogWorkspace({
  branchLogError,
  branchLogs,
  branchLogStatus,
  git,
  selectedBranch,
  text,
}: {
  branchLogError?: AppError | null;
  branchLogs?: Record<string, GitCommitNode[]>;
  branchLogStatus: AsyncStatus;
  git: GitVisualization;
  selectedBranch: string | null;
  text: V2Copy;
}) {
  const [query, setQuery] = useState("");
  const selected = git.branches.find((branch) => branch.name === selectedBranch) ?? git.branches[0] ?? null;
  const commits = useMemo(() => {
    const rawCommits = selected ? branchLogs?.[selected.name] ?? git.recentCommits : [];
    return filterCommits(rawCommits, query);
  }, [branchLogs, git.recentCommits, query, selected]);
  const isLoading = Boolean(selected && !branchLogs?.[selected.name] && branchLogStatus === "loading");

  return (
    <section className="grid min-h-0 grid-rows-[40px_34px_minmax(0,1fr)]">
      <LogToolbar query={query} selected={selected} text={text} onQueryChange={setQuery} />
      <LogHeader text={text} />
      <div className="min-h-0 overflow-auto">
        {isLoading ? <p className="p-4 text-xs text-muted-foreground">{text.gitBoard.loadingBranchLine}</p> : null}
        {branchLogError ? <p className="m-3 rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">{branchLogError.message}</p> : null}
        {commits.map((commit, index) => (
          <CommitRow commit={commit} commits={commits} index={index} key={commit.hash} selectedBranch={selected?.name ?? null} />
        ))}
        {!commits.length && !isLoading ? <p className="p-4 text-xs text-muted-foreground">{text.gitBoard.selectBranchLine}</p> : null}
      </div>
    </section>
  );
}

function LogToolbar({
  query,
  selected,
  text,
  onQueryChange,
}: {
  query: string;
  selected: GitBranchRef | null;
  text: V2Copy;
  onQueryChange: (value: string) => void;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 border-b border-border bg-panel px-2 text-xs">
      <div className="flex h-7 w-56 items-center gap-2 rounded border border-border bg-background px-2 text-muted-foreground">
        <Search className="h-3.5 w-3.5" />
        <input className="min-w-0 flex-1 bg-transparent outline-none" onChange={(event) => onQueryChange(event.target.value)} placeholder={text.gitBoard.textOrHash} value={query} />
      </div>
      <FilterButton label={text.gitBoard.filterBranch} value={selected?.name ?? text.gitBoard.none} />
      <FilterButton label={text.gitBoard.filterUser} />
      <FilterButton label={text.gitBoard.filterDate} />
      <FilterButton label={text.gitBoard.filterPaths} />
    </div>
  );
}

function FilterButton({ label, value }: { label: string; value?: string }) {
  return (
    <button className="inline-flex h-7 max-w-[220px] items-center gap-1 rounded px-2 text-muted-foreground hover:bg-muted hover:text-foreground" type="button">
      <span>{label}</span>
      {value ? <span className="truncate text-foreground">{stripRemotePrefix(value)}</span> : null}
      <ChevronDown className="h-3.5 w-3.5" />
    </button>
  );
}

function LogHeader({ text }: { text: V2Copy }) {
  return (
    <div className="grid grid-cols-[92px_minmax(0,1fr)_220px_150px] border-b border-border bg-background px-3 text-[11px] text-muted-foreground">
      <span className="flex items-center">{text.gitBoard.headerGraph}</span>
      <span className="flex items-center">{text.gitBoard.headerCommit}</span>
      <span className="flex items-center">{text.gitBoard.headerAuthor}</span>
      <span className="flex items-center justify-end">{text.gitBoard.headerTime}</span>
    </div>
  );
}

function CommitRow({
  commit,
  commits,
  index,
  selectedBranch,
}: {
  commit: GitCommitNode;
  commits: GitCommitNode[];
  index: number;
  selectedBranch: string | null;
}) {
  const highlighted = isCommitOnBranch(commit, selectedBranch);
  return (
    <div className={cn(
      "grid min-h-9 grid-cols-[92px_minmax(0,1fr)_220px_150px] items-center px-3 text-xs",
      index % 2 === 0 ? "bg-background" : "bg-panel/60",
      highlighted && "shadow-[inset_2px_0_0_hsl(var(--accent))]",
    )}>
      <BranchLineGraph commit={commit} commits={commits} />
      <div className="min-w-0">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate">{commit.subject}</span>
          {commit.refs.map((ref) => (
            <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground" key={ref}>{stripRemotePrefix(ref)}</span>
          ))}
        </div>
      </div>
      <span className="truncate text-muted-foreground">{commit.author}</span>
      <span className="text-right text-muted-foreground">{formatEpoch(commit.timestamp)}</span>
    </div>
  );
}

function BranchLineGraph({ commit, commits }: { commit: GitCommitNode; commits: GitCommitNode[] }) {
  const activeX = railX(commit.colorIndex);
  const parentColors = commit.parentHashes
    .map((hash) => commits.find((candidate) => candidate.hash === hash || candidate.shortHash === hash.slice(0, 7))?.colorIndex)
    .filter((value): value is number => typeof value === "number");

  return (
    <div className="relative h-9">
      <svg aria-hidden="true" className="h-9 w-[84px]" viewBox="0 0 84 36">
        {railIndexes().map((rail) => (
          <line key={rail} stroke="hsl(var(--border))" strokeWidth="1" x1={railX(rail)} x2={railX(rail)} y1="0" y2="36" />
        ))}
        {parentColors.map((parentColor, index) => (
          parentColor === commit.colorIndex ? null : (
            <path
              d={`M ${activeX} 18 C ${activeX} 26, ${railX(parentColor)} 26, ${railX(parentColor)} 36`}
              fill="none"
              key={`${parentColor}-${index}`}
              stroke={graphStroke(parentColor)}
              strokeWidth="2"
            />
          )
        ))}
        <line stroke={graphStroke(commit.colorIndex)} strokeWidth="2" x1={activeX} x2={activeX} y1="0" y2="36" />
        <circle cx={activeX} cy="18" fill={graphStroke(commit.colorIndex)} r={commit.isHead ? "5" : "4"} stroke="hsl(var(--background))" strokeWidth="2" />
        {commit.parentHashes.length > 1 ? <circle cx={activeX + 10} cy="18" fill="hsl(var(--muted-foreground))" r="2" /> : null}
      </svg>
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
  return commits.filter((commit) => commit.subject.toLowerCase().includes(normalized) || commit.hash.toLowerCase().includes(normalized));
}

function isCommitOnBranch(commit: GitCommitNode, branchName: string | null) {
  if (!branchName) return false;
  return (
    commit.branchRefs.includes(branchName)
    || commit.refs.includes(branchName)
    || commit.refs.some((ref) => ref.endsWith(`/${branchName}`))
  );
}

function stripRemotePrefix(value: string) {
  return value.replace(/^remotes\//, "");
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

function railIndexes() {
  return [0, 1, 2, 3, 4];
}

function railX(index: number) {
  return 14 + (index % 5) * 12;
}

function formatEpoch(value: string) {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? new Date(seconds * 1000).toLocaleString() : "";
}
