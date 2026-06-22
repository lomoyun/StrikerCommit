import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileCode2,
  FilePlus2,
  FileText,
  FileX2,
  Folder,
  GitBranch,
  GitCommit,
  GitPullRequest,
  ListFilter,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Users,
  Workflow,
} from "lucide-react";
import { Fragment, useEffect, useMemo, useState, type ReactNode } from "react";
import { EmptyState } from "../../components/ui/EmptyState";
import { MetricCard } from "../../components/ui/MetricCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { FileChange, FileChangeStatus } from "../../types/contracts";
import type { ReviewFile } from "../../types/reviewSession";
import { lineBg, lineColor } from "./diffPresentation";
import {
  activityTone,
  fileStats,
  fileStatusCode,
  fileStatusTone,
  filesForTurn,
  formatEpochDateTime,
  formatEpochTime,
  latestCommits,
  projectName,
  riskTone,
  selectedTurn,
  shortCommit,
  sourceTurnsForFile,
  turnSuccessRate,
  turnTone,
} from "./workspaceSelectors";
import type { V2Data } from "./v2Model";

interface WorkspaceOverviewProps {
  data: V2Data;
  selectedTurnId: string;
  text: V2Copy;
  onNavigate: (view: "overview" | "session" | "changes") => void;
  onSelectActivity: (activityId: string) => void;
  onSelectFile: (change: FileChange) => void;
  onSelectTurn: (turnId: string) => void;
}

export function WorkspaceOverview(props: WorkspaceOverviewProps) {
  const scopedTurn = selectedTurn(props.data, props.selectedTurnId);
  const files = useMemo(
    () => filesForTurn(props.data.reviewSession.reviewFiles, props.data.reviewSession.turns, props.selectedTurnId),
    [props.data.reviewSession.reviewFiles, props.data.reviewSession.turns, props.selectedTurnId],
  );

  return (
    <section className="grid h-full min-h-0 grid-rows-[minmax(0,1fr)_176px] gap-4 bg-background p-4">
      <div className="grid min-h-0 grid-cols-[300px_minmax(0,1fr)_360px] gap-4">
        <GitOverviewPanel data={props.data} text={props.text} />
        <SessionFlowPanel
          data={props.data}
          selectedTurnId={props.selectedTurnId}
          text={props.text}
          onSelectActivity={props.onSelectActivity}
          onSelectTurn={props.onSelectTurn}
        />
        <FileImpactPanel
          data={props.data}
          files={files}
          selectedTurnLabel={scopedTurn ? `Turn ${scopedTurn.index}` : props.text.review.scope.session}
          text={props.text}
          onNavigate={props.onNavigate}
          onSelectFile={props.onSelectFile}
        />
      </div>
      <RelationshipOverview data={props.data} text={props.text} onNavigate={props.onNavigate} />
    </section>
  );
}

function GitOverviewPanel({ data, text }: { data: V2Data; text: V2Copy }) {
  const git = data.gitVisualization;
  const stats = fileStats(data.repositoryStatus.changes);
  const commits = latestCommits(git);

  return (
    <aside className="workspace-scrollbar min-h-0 overflow-auto rounded-xl border border-border bg-panel p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="mb-4">
        <h2 className="text-base font-semibold">{text.workspace.overview.branchSummary}</h2>
        <div className="mt-3 rounded-lg border border-border bg-subtle p-4">
          <div className="mb-3 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <GitBranch className="h-4 w-4 shrink-0 text-success" />
              <span className="truncate font-mono text-sm font-semibold">{data.branch}</span>
            </div>
            <StatusBadge tone={data.repositoryStatus.isDirty ? "warning" : "success"}>
              {data.repositoryStatus.isDirty ? text.workspace.overview.dirty : text.workspace.overview.synced}
            </StatusBadge>
          </div>
          <div className="grid grid-cols-[1fr_auto] gap-2 text-xs text-muted-foreground">
            <span>{text.workspace.overview.basedOn}</span>
            <span className="truncate font-mono text-foreground">{git?.upstreamBranch ?? "main"}</span>
            <span>{text.workspace.overview.aheadBehind}</span>
            <span className="font-mono text-foreground">Ahead {git?.ahead ?? 0} / Behind {git?.behind ?? 0}</span>
          </div>
        </div>
      </div>

      <div className="mb-4">
        <h3 className="mb-3 text-sm font-semibold">{text.workspace.overview.recentCommits}</h3>
        {!commits.length ? <EmptyState title={text.workspace.overview.noCommits} /> : null}
        <div className="relative space-y-3">
          {commits.length > 1 ? <div className="absolute bottom-3 left-[5px] top-3 w-px bg-border" /> : null}
          {commits.map((commit) => (
            <div className="relative pl-5 text-xs" key={commit.hash}>
              <span className={cn("absolute left-0 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-panel", commit.isHead ? "bg-accent" : "bg-tertiary-foreground")} />
              <div className="flex items-center justify-between gap-2">
                <div className="font-mono font-semibold">{commit.shortHash}</div>
                <span className="shrink-0 text-muted-foreground">{formatEpochDateTime(commit.timestamp)}</span>
              </div>
              <div className="mt-0.5 line-clamp-2 text-foreground">{commit.subject}</div>
              <div className="mt-1 flex items-center gap-1 text-muted-foreground">
                <GitCommit className="h-3 w-3" />
                <span className="truncate">{commit.author}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 className="mb-3 text-sm font-semibold">{text.workspace.overview.gitStatus}</h3>
        <div className="grid grid-cols-2 gap-2">
          <MetricCard icon={<CheckCircle2 className="h-3.5 w-3.5 text-success" />} label={text.workspace.overview.committed} value={commits.length} />
          <MetricCard icon={<Clock3 className="h-3.5 w-3.5 text-warning" />} label={text.workspace.overview.dirty} tone={stats.total ? "warning" : "success"} value={stats.total} />
          <MetricCard icon={<ShieldAlert className="h-3.5 w-3.5 text-danger" />} label={text.workspace.overview.conflicts} tone="success" value={0} />
          <MetricCard icon={<GitPullRequest className="h-3.5 w-3.5 text-accent" />} label={text.workspace.overview.sync} tone={git?.behind ? "warning" : "success"} value={git?.behind ? "Behind" : "Yes"} />
        </div>
      </div>
    </aside>
  );
}

function SessionFlowPanel({
  data,
  selectedTurnId,
  text,
  onSelectActivity,
  onSelectTurn,
}: {
  data: V2Data;
  selectedTurnId: string;
  text: V2Copy;
  onSelectActivity: (activityId: string) => void;
  onSelectTurn: (turnId: string) => void;
}) {
  const [changedOnly, setChangedOnly] = useState(() => readBooleanPreference("adw.overview.changedOnly", false));
  const [sessionDetailOpen, setSessionDetailOpen] = useState(() => readBooleanPreference("adw.overview.sessionDetailOpen", true));
  const visibleTurns = changedOnly ? data.reviewSession.turns.filter((turn) => turn.changedFiles.length) : data.reviewSession.turns;

  useEffect(() => {
    window.localStorage.setItem("adw.overview.changedOnly", String(changedOnly));
  }, [changedOnly]);

  useEffect(() => {
    window.localStorage.setItem("adw.overview.sessionDetailOpen", String(sessionDetailOpen));
  }, [sessionDetailOpen]);

  return (
    <main className="workspace-scrollbar min-h-0 overflow-auto rounded-xl border border-border bg-panel p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold">{text.workspace.overview.sessionFlow}</h2>
        <div className="flex items-center gap-2">
          <button
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => setSessionDetailOpen(!sessionDetailOpen)}
            type="button"
          >
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", sessionDetailOpen ? "rotate-180" : "")} />
            {sessionDetailOpen ? text.review.scope.hideDetails : text.review.scope.showDetails}
          </button>
          <button
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-md border px-2 text-xs",
              changedOnly ? "border-accent bg-accent/10 text-accent" : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
            onClick={() => setChangedOnly(!changedOnly)}
            type="button"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {text.workspace.timeline.changedOnly}
          </button>
          <StatusBadge tone={riskTone(data.reviewSession.riskAssessment.level)}>{data.riskLabel}</StatusBadge>
        </div>
      </div>
      {!data.activities.length ? <EmptyState title={text.workspace.overview.noSessions} /> : null}
      <div className="space-y-3">
        {data.activities.map((activity, index) => {
          const active = activity.id === data.selectedActivityId || (!data.selectedActivityId && index === 0);
          const expanded = active && sessionDetailOpen;
          return (
            <section className={cn("rounded-xl border bg-background", active ? "border-accent shadow-[0_0_0_1px_hsl(var(--accent)/0.18)]" : "border-border")} key={activity.id}>
              <button className="grid w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 p-3 text-left" onClick={() => onSelectActivity(activity.id)} type="button">
                <span className={cn("grid h-8 w-8 place-items-center rounded-full text-xs font-semibold", active ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>{index + 1}</span>
                <span className="min-w-0">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm font-semibold">{activity.title}</span>
                    <StatusBadge tone={activityTone(activity.status)}>{activity.status}</StatusBadge>
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">
                    {activity.time} / {activity.turnCount} turns / {activity.fileCount} files / +{activity.additions} -{activity.deletions}
                  </span>
                </span>
                <span className="text-right text-xs text-muted-foreground">
                  <span className="block">{turnSuccessRate(data.reviewSession.turns)}%</span>
                  <span className="mt-0.5 block">success</span>
                </span>
              </button>
              {expanded ? (
                <div className="grid grid-cols-[220px_minmax(0,1fr)] gap-4 border-t border-border p-4">
                  <div className="rounded-lg border border-border bg-subtle p-3">
                    <div className="mb-3 flex items-center gap-2">
                      <Users className="h-4 w-4 text-accent" />
                      <span className="text-sm font-semibold">{text.workspace.sessions.live}</span>
                    </div>
                    <div className="space-y-2 text-xs text-muted-foreground">
                      <div className="flex justify-between gap-2"><span>{text.workspace.sessionHeader.branch}</span><span className="truncate font-mono text-foreground">{activity.branch}</span></div>
                      <div className="flex justify-between gap-2"><span>{text.workspace.sessionHeader.files}</span><span className="text-foreground">{activity.fileCount}</span></div>
                      <div className="flex justify-between gap-2"><span>{text.workspace.sessionHeader.turns}</span><span className="text-foreground">{activity.turnCount}</span></div>
                      <div className="flex justify-between gap-2"><span>{text.workspace.sessionHeader.risk}</span><span className={riskTextClass(data)}>{data.riskLabel.replace("Risk: ", "")}</span></div>
                    </div>
                    <button
                      className={cn("mt-3 w-full rounded-md border px-2 py-1.5 text-xs", selectedTurnId === "all" ? "border-accent bg-accent/10 text-accent" : "border-border text-muted-foreground hover:bg-muted")}
                      onClick={() => onSelectTurn("all")}
                      type="button"
                    >
                      {text.workspace.timeline.all}
                    </button>
                  </div>
                  <div className="relative space-y-3 pl-4">
                    <div className="absolute bottom-4 left-[5px] top-4 w-px bg-border" />
                    {visibleTurns.map((turn) => {
                      const stats = fileStats(turn.changedFiles);
                      return (
                        <button
                          className={cn(
                            "relative grid w-full grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-lg border p-3 text-left",
                            selectedTurnId === turn.id ? "border-accent bg-accent/5 shadow-[0_0_0_1px_hsl(var(--accent)/0.12)]" : "border-border bg-subtle hover:bg-muted",
                          )}
                          key={turn.id}
                          onClick={() => onSelectTurn(turn.id)}
                          type="button"
                        >
                          <span className={cn("absolute -left-[20px] top-4 h-3 w-3 rounded-full border-2 border-panel", selectedTurnId === turn.id ? "bg-accent" : "bg-muted-foreground")} />
                          <div className="min-w-0">
                            <div className="mb-1 flex items-center gap-2">
                              <span className="text-xs font-semibold">Turn {turn.index.toString().padStart(2, "0")}</span>
                              <StatusBadge tone={turnTone(turn.status)}>{turn.status}</StatusBadge>
                            </div>
                            <div className="truncate text-sm">{turn.userMessageSummary || turn.assistantMessageSummary}</div>
                            <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
                              <span>{turn.changedFiles.length} files</span>
                              <span>{formatEpochTime(turn.startedAt)}</span>
                            </div>
                          </div>
                          <div className="self-end text-right text-xs">
                            <div><span className="text-success">+{stats.additions}</span> <span className="text-danger">-{stats.deletions}</span></div>
                            <div className="mt-1 text-muted-foreground">{turn.commands.length} {text.workspace.timeline.commands}</div>
                          </div>
                        </button>
                      );
                    })}
                    {!visibleTurns.length ? <EmptyState title={text.workspace.timeline.noTurns} /> : null}
                  </div>
                </div>
              ) : null}
            </section>
          );
        })}
        <TurnFlowSummary data={data} />
      </div>
    </main>
  );
}

function TurnFlowSummary({ data }: { data: V2Data }) {
  const stats = fileStats(data.reviewSession.reviewFiles);
  const turnCounts = data.reviewSession.turns.reduce((counts, turn) => {
    counts.total += 1;
    if (turn.status === "failed") counts.failed += 1;
    else if (turn.status === "planned") counts.waiting += 1;
    else counts.completed += 1;
    return counts;
  }, { completed: 0, failed: 0, total: 0, waiting: 0 });
  const items = [
    { icon: <Workflow className="h-4 w-4" />, label: "Turn", value: `${turnCounts.total} total`, detail: `${turnCounts.completed} done / ${turnCounts.failed} failed`, tone: "primary" as const },
    { icon: <FileText className="h-4 w-4" />, label: "Files", value: `${stats.total} changed`, detail: `${stats.added} added / ${stats.deleted} deleted`, tone: "warning" as const },
    { icon: <CheckCircle2 className="h-4 w-4" />, label: "Lines", value: `+${stats.additions} -${stats.deletions}`, detail: `${stats.modified} modified / ${stats.untracked} untracked`, tone: "success" as const },
    { icon: <ShieldAlert className="h-4 w-4" />, label: "Risk", value: data.riskLabel.replace("Risk: ", ""), detail: `${data.reviewSession.riskAssessment.reasons.length} reasons`, tone: riskTone(data.reviewSession.riskAssessment.level) as "success" | "warning" | "danger" },
  ];

  return (
    <section className="rounded-xl border border-border bg-subtle p-3">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold">Execution Summary</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">Derived from current session, turns, and changed files.</p>
        </div>
        <StatusBadge tone={riskTone(data.reviewSession.riskAssessment.level)}>{data.riskLabel}</StatusBadge>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {items.map((item) => (
          <div className="rounded-lg border border-border bg-background p-3" key={item.label}>
            <div className={cn("mb-2 flex items-center gap-2 text-xs", summaryToneClass(item.tone))}>
              {item.icon}
              <span>{item.label}</span>
            </div>
            <div className="truncate text-sm font-semibold">{item.value}</div>
            <div className="mt-1 truncate text-xs text-muted-foreground">{item.detail}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function summaryToneClass(tone: "primary" | "success" | "warning" | "danger") {
  if (tone === "danger") return "text-danger";
  if (tone === "warning") return "text-warning";
  if (tone === "success") return "text-success";
  return "text-accent";
}

function FileImpactPanel({
  data,
  files,
  selectedTurnLabel,
  text,
  onNavigate,
  onSelectFile,
}: {
  data: V2Data;
  files: ReviewFile[];
  selectedTurnLabel: string;
  text: V2Copy;
  onNavigate: (view: "overview" | "session" | "changes") => void;
  onSelectFile: (change: FileChange) => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | FileChangeStatus>("all");
  const [collapsedDirectories, setCollapsedDirectories] = useState<Set<string>>(() => readCollapsedDirectories());
  const visibleFiles = files.filter((file) => {
    const normalized = query.trim().toLowerCase();
    const matchesQuery = !normalized || file.path.toLowerCase().includes(normalized);
    const matchesStatus = status === "all" || file.status === status;
    return matchesQuery && matchesStatus;
  });
  const fileTree = useMemo(() => buildFileTree(visibleFiles), [visibleFiles]);
  const diffLines = data.selectedDiff?.hunks.flatMap((hunk) => [hunk.header, ...hunk.lines]).slice(0, 12) ?? [];
  const toggleDirectory = (path: string) => {
    setCollapsedDirectories((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      window.localStorage.setItem("adw.overview.collapsedFileDirs", JSON.stringify([...next]));
      return next;
    });
  };

  return (
    <aside className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_244px] overflow-hidden rounded-xl border border-border bg-panel shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="border-b border-border p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{text.workspace.overview.fileImpact}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{selectedTurnLabel}</p>
          </div>
          <button className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-muted" onClick={() => onNavigate("changes")} type="button">
            {text.workspace.overview.openFullDiff}
          </button>
        </div>
        <div className="mb-2 flex h-8 items-center gap-2 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground">
          <Search className="h-3.5 w-3.5" />
          <input className="min-w-0 flex-1 bg-transparent outline-none" onChange={(event) => setQuery(event.target.value)} placeholder={text.workspace.files.search} value={query} />
          <ListFilter className="h-3.5 w-3.5" />
        </div>
        <div className="flex flex-wrap gap-1">
          {(["all", "added", "modified", "deleted", "renamed", "untracked"] as const).map((item) => (
            <button
              className={cn("rounded-md px-2 py-1 text-xs", status === item ? "bg-accent/10 text-accent" : "text-muted-foreground hover:bg-muted")}
              key={item}
              onClick={() => setStatus(item)}
              type="button"
            >
              {item === "all" ? text.workspace.files.all : localizedFileStatus(text, item)}
            </button>
          ))}
        </div>
      </div>
      <div className="workspace-scrollbar min-h-0 overflow-auto p-3">
        {!visibleFiles.length ? <EmptyState title={text.workspace.overview.noFiles} /> : null}
        <div className="space-y-2">
          {fileTree.files.map((file) => (
            <FileTreeFile data={data} file={file} key={file.path} selectedPath={data.selectedDiff?.path} text={text} onSelectFile={onSelectFile} />
          ))}
          {fileTree.children.map((directory) => (
            <FileTreeDirectory
              collapsedDirectories={collapsedDirectories}
              data={data}
              directory={directory}
              key={directory.path}
              selectedPath={data.selectedDiff?.path}
              text={text}
              onSelectFile={onSelectFile}
              onToggleDirectory={toggleDirectory}
            />
          ))}
        </div>
      </div>
      <div className="border-t border-border p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold">{text.workspace.overview.miniDiff}</h3>
            <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">{data.selectedDiff?.path ?? text.workspace.state.noDiff}</p>
          </div>
          <FileCode2 className="h-4 w-4 shrink-0 text-muted-foreground" />
        </div>
        <div className="workspace-scrollbar h-[176px] overflow-auto rounded-md border border-border bg-background font-mono text-[11px]">
          {diffLines.length ? diffLines.map((line, index) => (
            <div className={cn("grid min-h-5 grid-cols-[36px_1fr] gap-2 px-2", lineBg(line))} key={`${index}-${line}`}>
              <span className="text-right text-muted-foreground">{index + 1}</span>
              <span className={cn("truncate", lineColor(line))}>{line}</span>
            </div>
          )) : <EmptyState className="m-3" title={text.workspace.state.noDiff} />}
        </div>
      </div>
    </aside>
  );
}

function readCollapsedDirectories() {
  try {
    const value = JSON.parse(window.localStorage.getItem("adw.overview.collapsedFileDirs") ?? "[]");
    if (Array.isArray(value) && value.every((item) => typeof item === "string")) {
      return new Set<string>(value);
    }
  } catch {
    // Ignore invalid local UI preference values.
  }
  return new Set<string>();
}

interface FileTreeDirectoryNode {
  children: FileTreeDirectoryNode[];
  files: ReviewFile[];
  name: string;
  path: string;
}

function buildFileTree(files: ReviewFile[]): FileTreeDirectoryNode {
  const root: FileTreeDirectoryNode = { children: [], files: [], name: "", path: "" };
  files.forEach((file) => {
    const segments = file.path.split(/[\\/]/).filter(Boolean);
    const filename = segments.pop();
    if (!filename) {
      root.files.push(file);
      return;
    }
    let directory = root;
    segments.forEach((segment) => {
      const path = directory.path ? `${directory.path}/${segment}` : segment;
      let child = directory.children.find((item) => item.path === path);
      if (!child) {
        child = { children: [], files: [], name: segment, path };
        directory.children.push(child);
      }
      directory = child;
    });
    directory.files.push(file);
  });
  sortDirectory(root);
  return root;
}

function sortDirectory(directory: FileTreeDirectoryNode) {
  directory.children.sort((left, right) => left.name.localeCompare(right.name));
  directory.files.sort((left, right) => left.path.localeCompare(right.path));
  directory.children.forEach(sortDirectory);
}

function FileTreeDirectory({
  collapsedDirectories,
  data,
  depth = 0,
  directory,
  selectedPath,
  text,
  onSelectFile,
  onToggleDirectory,
}: {
  collapsedDirectories: Set<string>;
  data: V2Data;
  depth?: number;
  directory: FileTreeDirectoryNode;
  selectedPath?: string;
  text: V2Copy;
  onSelectFile: (change: FileChange) => void;
  onToggleDirectory: (path: string) => void;
}) {
  const fileCount = countDirectoryFiles(directory);
  const collapsed = collapsedDirectories.has(directory.path);
  return (
    <div>
      <button
        aria-expanded={!collapsed}
        className="flex h-7 w-full items-center gap-2 rounded-md px-1 text-left text-xs font-semibold text-foreground hover:bg-muted"
        onClick={() => onToggleDirectory(directory.path)}
        style={{ paddingLeft: `${depth * 12 + 4}px` }}
        type="button"
      >
        <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", collapsed ? "-rotate-90" : "")} />
        <Folder className="h-4 w-4 text-accent" />
        <span className="truncate">{directory.name}</span>
        <span className="text-muted-foreground">{fileCount}</span>
      </button>
      {!collapsed ? (
        <div className="space-y-1">
          {directory.files.map((file) => (
            <FileTreeFile data={data} depth={depth + 1} file={file} key={file.path} selectedPath={selectedPath} text={text} onSelectFile={onSelectFile} />
          ))}
          {directory.children.map((child) => (
            <FileTreeDirectory
              collapsedDirectories={collapsedDirectories}
              data={data}
              depth={depth + 1}
              directory={child}
              key={child.path}
              selectedPath={selectedPath}
              text={text}
              onSelectFile={onSelectFile}
              onToggleDirectory={onToggleDirectory}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function FileTreeFile({
  data,
  depth = 0,
  file,
  selectedPath,
  text,
  onSelectFile,
}: {
  data: V2Data;
  depth?: number;
  file: ReviewFile;
  selectedPath?: string;
  text: V2Copy;
  onSelectFile: (change: FileChange) => void;
}) {
  const turns = sourceTurnsForFile(data.reviewSession.turns, file.path);
  const selected = selectedPath === file.path;
  return (
    <button
      className={cn(
        "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-md border px-2 py-2 text-left text-xs",
        selected ? "border-accent bg-accent/10" : "border-transparent bg-background hover:border-border hover:bg-muted",
      )}
      onClick={() => onSelectFile(file)}
      style={{ paddingLeft: `${depth * 12 + 8}px` }}
      type="button"
    >
      <span className="min-w-0">
        <span className="flex min-w-0 items-center gap-2">
          <FileStatusIcon status={file.status} />
          <span className="truncate font-mono text-foreground">{fileName(file.path)}</span>
        </span>
        <span className="mt-1 block truncate text-muted-foreground">{turns.length ? `Turn ${turns.map((turn) => turn.index).join(", ")}` : text.workspace.files.source}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        <StatusBadge dot={false} tone={fileStatusTone(file.status)}>{localizedFileStatus(text, file.status)}</StatusBadge>
        <span className="font-mono"><span className="text-success">+{file.additions}</span> <span className="text-danger">-{file.deletions}</span></span>
        <span className="w-4 text-right font-mono text-muted-foreground">{fileStatusCode(file.status)}</span>
      </span>
    </button>
  );
}

function FileStatusIcon({ status }: { status: FileChangeStatus }) {
  if (status === "added") return <FilePlus2 className="h-3.5 w-3.5 shrink-0 text-success" />;
  if (status === "untracked") return <FilePlus2 className="h-3.5 w-3.5 shrink-0 text-warning" />;
  if (status === "deleted") return <FileX2 className="h-3.5 w-3.5 shrink-0 text-danger" />;
  return <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />;
}

function countDirectoryFiles(directory: FileTreeDirectoryNode): number {
  return directory.files.length + directory.children.reduce((total, child) => total + countDirectoryFiles(child), 0);
}

function fileName(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}

function localizedFileStatus(text: V2Copy, status: FileChangeStatus) {
  return {
    added: text.workspace.files.added,
    deleted: text.workspace.files.deleted,
    modified: text.workspace.files.modified,
    renamed: text.workspace.files.renamed,
    untracked: text.workspace.files.untracked,
  }[status];
}

function riskTextClass(data: V2Data) {
  const tone = riskTone(data.reviewSession.riskAssessment.level);
  if (tone === "danger") return "font-medium text-danger";
  if (tone === "warning") return "font-medium text-warning";
  return "font-medium text-success";
}

function readBooleanPreference(key: string, fallback: boolean) {
  const value = window.localStorage.getItem(key);
  if (value === "true") return true;
  if (value === "false") return false;
  return fallback;
}

function RelationshipOverview({ data, text, onNavigate }: { data: V2Data; text: V2Copy; onNavigate: (view: "overview" | "session" | "changes") => void }) {
  const stats = fileStats(data.repositoryStatus.changes);
  const turnCounts = data.reviewSession.turns.reduce((counts, turn) => {
    counts.total += 1;
    if (turn.status === "failed") counts.failed += 1;
    else if (turn.status === "planned") counts.waiting += 1;
    else counts.success += 1;
    return counts;
  }, { failed: 0, success: 0, total: 0, waiting: 0 });
  const nodes: RelationshipNodeConfig[] = [
    {
      icon: <GitBranch className="h-6 w-6" />,
      lines: [data.branch, shortCommit(data.repositoryStatus.head), data.repositoryStatus.isDirty ? text.top.dirty : text.top.clean],
      onClick: () => onNavigate("overview"),
      title: text.workspace.relationship.git,
      tone: data.repositoryStatus.isDirty ? "warning" : "success",
    },
    {
      icon: <Users className="h-6 w-6" />,
      lines: [`${data.activities.length} total`, `${data.activities.filter((item) => item.status === "Reviewing").length} active`, `${data.activities.filter((item) => item.status === "Committed").length} done`],
      onClick: () => onNavigate("session"),
      title: text.workspace.relationship.session,
      tone: "primary",
    },
    {
      icon: <Workflow className="h-6 w-6" />,
      lines: [`${turnCounts.total} total`, `${turnCounts.success} success`, `${turnCounts.failed} failed`, `${turnCounts.waiting} waiting`],
      onClick: () => onNavigate("session"),
      title: text.workspace.relationship.turn,
      tone: turnCounts.failed ? "warning" : "purple",
    },
    {
      icon: <FileText className="h-6 w-6" />,
      lines: [`${stats.total} total`, `${stats.modified} modified`, `${stats.added} added / ${stats.deleted} deleted`, `${stats.untracked} untracked`],
      onClick: () => onNavigate("changes"),
      title: text.workspace.relationship.file,
      tone: stats.total ? "warning" : "success",
    },
  ];

  return (
    <div className="workspace-scrollbar h-full min-h-0 overflow-auto rounded-xl border border-border bg-panel p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="mb-3 flex items-center gap-2">
        <ShieldAlert className="h-4 w-4 text-accent" />
        <h2 className="text-base font-semibold">{text.workspace.overview.relationship}</h2>
        <span className="text-xs text-muted-foreground">{projectName(data.repositoryPath)}</span>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] items-stretch gap-3">
        {nodes.map((node, index) => (
          <Fragment key={node.title}>
            <RelationshipNode node={node} />
            {index < nodes.length - 1 ? <ArrowRight className="mt-12 h-4 w-4 text-muted-foreground" /> : null}
          </Fragment>
        ))}
      </div>
    </div>
  );
}

interface RelationshipNodeConfig {
  icon: ReactNode;
  lines: string[];
  onClick: () => void;
  title: string;
  tone: "primary" | "purple" | "success" | "warning";
}

function RelationshipNode({ node }: { node: RelationshipNodeConfig }) {
  const toneClass = {
    primary: "border-accent/30 bg-accent/10 text-accent",
    purple: "border-violet-500/30 bg-violet-500/10 text-violet-500",
    success: "border-success/30 bg-success/10 text-success",
    warning: "border-warning/30 bg-warning/10 text-warning",
  }[node.tone];

  return (
    <button className="grid grid-cols-[40px_minmax(0,1fr)] gap-3 rounded-lg border border-border bg-background p-3 text-left hover:border-accent hover:bg-accent/5" onClick={node.onClick} type="button">
      <span className={cn("grid h-10 w-10 place-items-center rounded-lg border", toneClass)}>{node.icon}</span>
      <span className="min-w-0">
        <span className="mb-2 block text-sm font-semibold">{node.title}</span>
        <span className="space-y-1 text-xs text-muted-foreground">
          {node.lines.map((line, index) => <span className="block truncate" key={`${line}-${index}`}>{line}</span>)}
        </span>
      </span>
    </button>
  );
}
