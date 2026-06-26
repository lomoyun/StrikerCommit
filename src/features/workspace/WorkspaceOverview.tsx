import {
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileCode2,
  FileText,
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
import { useEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent } from "react";
import { EmptyState } from "../../components/ui/EmptyState";
import { MetricCard } from "../../components/ui/MetricCard";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { FileChange, FileChangeStatus } from "../../types/contracts";
import type { ReviewFile } from "../../types/reviewSession";
import { lineBg, lineColor } from "./diffPresentation";
import { FactChainGraphPanel, type FactChainGlowRequest } from "./FactChainGraphPanel";
import { buildFactChainGraph } from "./factChainModel";
import { GitGraphMini } from "./GitContextPanels";
import { buildCommitPlanDraft } from "./commitProposalModel";
import type { PartialReviewContext } from "./reviewContextModel";
import { groupTurnFiles } from "./turnFileGroupingModel";
import {
  activityStatusLabel,
  activityTone,
  fileStats,
  fileStatusCode,
  filesForTurn,
  formatEpochDateTime,
  formatEpochTime,
  latestCommits,
  projectName,
  riskLabelText,
  riskTone,
  selectedTurn,
  turnSuccessRate,
  turnTone,
} from "./workspaceSelectors";
import type { V2Data } from "./v2Model";

const factChainHeightPreferenceKey = "adw.overview.factChainHeight";
const factChainMinHeight = 160;
const factChainMaxHeight = 520;

interface WorkspaceOverviewProps {
  data: V2Data;
  selectedCommitProposalId?: string | null;
  selectedFilePath?: string | null;
  selectedTurnId: string;
  text: V2Copy;
  factChainGlow?: FactChainGlowRequest | null;
  onNavigate: (context: PartialReviewContext) => void;
  onSelectActivity: (activityId: string) => void;
  onSelectFile: (change: FileChange) => void;
  onSelectTurn: (turnId: string) => void;
}

export function WorkspaceOverview(props: WorkspaceOverviewProps) {
  const [factChainHeight, setFactChainHeight] = useState(() => readFactChainHeight());
  const resizeRef = useRef<{ startHeight: number; startY: number } | null>(null);
  const scopedTurn = selectedTurn(props.data, props.selectedTurnId);
  const hasFactChainData = props.data.reviewSession.turns.length > 0;
  const commitDraft = useMemo(() => buildCommitPlanDraft({
    fallbackMessage: props.data.reviewSession.commitPlan.message,
    files: props.data.reviewSession.reviewFiles,
    riskAssessment: props.data.reviewSession.riskAssessment,
    turns: props.data.reviewSession.turns,
  }), [props.data.reviewSession.commitPlan.message, props.data.reviewSession.reviewFiles, props.data.reviewSession.riskAssessment, props.data.reviewSession.turns]);
  const factGraph = useMemo(() => buildFactChainGraph({
    branch: props.data.branch,
    commitProposals: commitDraft.proposals,
    headCommit: props.data.repositoryStatus.head,
    repositoryPath: props.data.repositoryPath,
    session: props.data.reviewSession,
  }), [commitDraft.proposals, props.data.branch, props.data.repositoryPath, props.data.repositoryStatus.head, props.data.reviewSession]);
  const files = useMemo(
    () => filesForTurn(props.data.reviewSession.reviewFiles, props.data.reviewSession.turns, props.selectedTurnId),
    [props.data.reviewSession.reviewFiles, props.data.reviewSession.turns, props.selectedTurnId],
  );

  useEffect(() => {
    window.localStorage.setItem(factChainHeightPreferenceKey, String(factChainHeight));
  }, [factChainHeight]);

  return (
    <section className="grid h-full min-h-0 bg-background p-4" style={{ gridTemplateRows: hasFactChainData ? `minmax(220px, 45%) 8px minmax(0,1fr)` : `minmax(0,1fr)` }}>
      {hasFactChainData ? (
        <>
          <FactChainGraphPanel
            graph={factGraph}
            projectName={projectName(props.data.repositoryPath)}
            selectedCommitProposalId={props.selectedCommitProposalId}
            selectedFilePath={props.selectedFilePath}
            selectedTurnId={props.selectedTurnId}
            text={props.text}
            factChainGlow={props.factChainGlow}
            onNavigate={props.onNavigate}
          />
          <button
            aria-label={props.text.workspace.overview.resizeFactChain}
            className="group my-1 grid cursor-row-resize place-items-center rounded border-y border-transparent bg-background hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            onPointerDown={(event) => startFactChainResize(event, factChainHeight, resizeRef)}
            onPointerMove={(event) => dragFactChainResize(event, resizeRef, setFactChainHeight)}
            onPointerUp={(event) => stopFactChainResize(event, resizeRef)}
            role="separator"
            title={props.text.workspace.overview.resizeFactChain}
            type="button"
          >
            <span className="h-px w-12 rounded-full bg-border group-hover:bg-accent" />
          </button>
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
              selectedFilePath={props.selectedFilePath}
              selectedTurnLabel={scopedTurn ? `Turn ${scopedTurn.index}` : props.text.review.scope.session}
              text={props.text}
              onNavigate={props.onNavigate}
              onSelectFile={props.onSelectFile}
            />
          </div>
        </>
      ) : (
        <div className="grid min-h-0 grid-cols-[300px_minmax(0,1fr)_360px] gap-4">
          <GitOverviewPanel data={props.data} text={props.text} />
          <SessionFlowPanel
            data={props.data}
            selectedTurnId={props.selectedTurnId}
            text={props.text}
            onSelectActivity={props.onSelectActivity}
            onSelectTurn={props.onSelectTurn}
          />
          <EmptyState
            className="m-0 h-full"
            description={props.text.workspace.overview.factChainEmptyDesc}
            title={props.text.workspace.overview.factChainEmptyTitle}
          />
        </div>
      )}
    </section>
  );
}

function readFactChainHeight() {
  const value = Number(window.localStorage.getItem(factChainHeightPreferenceKey));
  return Number.isFinite(value) ? clamp(value, factChainMinHeight, factChainMaxHeight) : 176;
}

function startFactChainResize(event: PointerEvent<HTMLButtonElement>, height: number, resizeRef: MutableRefObject<{ startHeight: number; startY: number } | null>) {
  event.currentTarget.setPointerCapture(event.pointerId);
  resizeRef.current = { startHeight: height, startY: event.clientY };
}

function dragFactChainResize(
  event: PointerEvent<HTMLButtonElement>,
  resizeRef: MutableRefObject<{ startHeight: number; startY: number } | null>,
  setHeight: (height: number) => void,
) {
  const dragState = resizeRef.current;
  if (!dragState) return;
  setHeight(clamp(dragState.startHeight + dragState.startY - event.clientY, factChainMinHeight, factChainMaxHeight));
}

function stopFactChainResize(event: PointerEvent<HTMLButtonElement>, resizeRef: MutableRefObject<{ startHeight: number; startY: number } | null>) {
  event.currentTarget.releasePointerCapture(event.pointerId);
  resizeRef.current = null;
}

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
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
            <span className="font-mono text-foreground">{text.gitContext.metricAhead} {git?.ahead ?? 0} / {text.gitContext.metricBehind} {git?.behind ?? 0}</span>
          </div>
        </div>
      </div>

      <div className="mb-4">
        <GitGraphMini git={git} limit={4} text={text} title={text.workspace.overview.gitGraph} />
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
  const visibleTurns = (changedOnly ? data.reviewSession.turns.filter((turn) => turn.changedFiles.length) : data.reviewSession.turns)
    .slice()
    .sort((first, second) => second.index - first.index);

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
              changedOnly ? "border-border bg-selected text-foreground" : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
            onClick={() => setChangedOnly(!changedOnly)}
            type="button"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {text.workspace.timeline.changedOnly}
          </button>
          <StatusBadge tone={riskTone(data.reviewSession.riskAssessment.level)}>{riskLabelText(data.reviewSession.riskAssessment.level, text)}</StatusBadge>
        </div>
      </div>
      {!data.activities.length ? <EmptyState title={text.workspace.overview.noSessions} /> : null}
      <div className="space-y-3">
        {data.activities.map((activity, index) => {
          const active = activity.id === data.selectedActivityId || (!data.selectedActivityId && index === 0);
          const expanded = active && sessionDetailOpen;
          return (
            <section className={cn("rounded-xl border bg-background", active ? "border-border bg-selected border-l-2 border-l-accent" : "border-border")} key={activity.id}>
              <button className="grid w-full grid-cols-[36px_minmax(0,1fr)_auto] items-center gap-3 p-3 text-left" onClick={() => onSelectActivity(activity.id)} type="button">
                <span className={cn("grid h-8 w-8 place-items-center rounded-full text-xs font-semibold", active ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>{index + 1}</span>
                <span className="min-w-0">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-sm font-semibold">{activity.title}</span>
                    <StatusBadge tone={activityTone(activity.status)}>{activityStatusLabel(activity.status, text)}</StatusBadge>
                  </span>
                  <span className="mt-1 block truncate text-xs font-mono text-muted-foreground">
                    {activity.time} / {activity.turnCount} turns / {activity.fileCount} files / +{activity.additions} -{activity.deletions}
                  </span>
                </span>
                <span className="text-right text-xs text-muted-foreground">
                  <span className="block font-mono">{turnSuccessRate(data.reviewSession.turns)}%</span>
                  <span className="mt-0.5 block">{text.workspace.overview.success}</span>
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
                      <div className="flex justify-between gap-2"><span>{text.workspace.sessionHeader.files}</span><span className="font-mono text-foreground">{activity.fileCount}</span></div>
                      <div className="flex justify-between gap-2"><span>{text.workspace.sessionHeader.turns}</span><span className="font-mono text-foreground">{activity.turnCount}</span></div>
                      <div className="flex justify-between gap-2"><span>{text.workspace.sessionHeader.risk}</span><span className={riskTextClass(data)}>{riskLabelText(data.reviewSession.riskAssessment.level, text)}</span></div>
                    </div>
                    <button
                      className={cn("mt-3 w-full rounded-md border px-2 py-1.5 text-xs", selectedTurnId === "all" ? "border-border bg-selected text-foreground" : "border-border text-muted-foreground hover:bg-muted")}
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
                            selectedTurnId === turn.id ? "border-border bg-selected border-l-2 border-l-accent" : "border-border bg-subtle hover:bg-muted",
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
                              <span className="font-mono">{turn.changedFiles.length} files</span>
                              <span>{formatEpochTime(turn.startedAt)}</span>
                            </div>
                          </div>
                          <div className="self-end text-right text-xs font-mono">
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
        <TurnFlowSummary data={data} text={text} />
      </div>
    </main>
  );
}

function TurnFlowSummary({ data, text }: { data: V2Data; text: V2Copy }) {
  const stats = fileStats(data.reviewSession.reviewFiles);
  const turnCounts = data.reviewSession.turns.reduce((counts, turn) => {
    counts.total += 1;
    if (turn.status === "failed") counts.failed += 1;
    else if (turn.status === "planned") counts.waiting += 1;
    else counts.completed += 1;
    return counts;
  }, { completed: 0, failed: 0, total: 0, waiting: 0 });
  const f = text.workspace.overview.flowSummary;
  const items = [
    { icon: <Workflow className="h-4 w-4" />, label: f.turn, mono: false, value: f.total.replace("{count}", String(turnCounts.total)), detail: f.doneFailed.replace("{done}", String(turnCounts.completed)).replace("{failed}", String(turnCounts.failed)), tone: "primary" as const },
    { icon: <FileText className="h-4 w-4" />, label: f.files, mono: false, value: f.changed.replace("{count}", String(stats.total)), detail: f.addedDeleted.replace("{added}", String(stats.added)).replace("{deleted}", String(stats.deleted)), tone: "warning" as const },
    { icon: <CheckCircle2 className="h-4 w-4" />, label: f.lines, mono: true, value: `+${stats.additions} -${stats.deletions}`, detail: f.modifiedUntracked.replace("{modified}", String(stats.modified)).replace("{untracked}", String(stats.untracked)), tone: "success" as const },
    { icon: <ShieldAlert className="h-4 w-4" />, label: text.workspace.sessionHeader.risk, mono: false, value: riskLabelText(data.reviewSession.riskAssessment.level, text), detail: `${data.reviewSession.riskAssessment.reasons.length} ${text.workspace.overview.reasonsUnit}`, tone: riskTone(data.reviewSession.riskAssessment.level) as "success" | "warning" | "danger" },
  ];

  return (
    <section className="rounded-xl border border-border bg-subtle p-3">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold">{text.workspace.overview.executionSummary}</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">{text.workspace.overview.executionSummaryDesc}</p>
        </div>
        <StatusBadge tone={riskTone(data.reviewSession.riskAssessment.level)}>{riskLabelText(data.reviewSession.riskAssessment.level, text)}</StatusBadge>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {items.map((item) => (
          <div className="rounded-md bg-subtle p-3" key={item.label}>
            <div className={cn("mb-2 flex items-center gap-2 text-xs", summaryToneClass(item.tone))}>
              {item.icon}
              <span>{item.label}</span>
            </div>
            <div className={cn("truncate text-sm font-semibold", item.mono && "font-mono")}>{item.value}</div>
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
  selectedFilePath,
  selectedTurnLabel,
  text,
  onNavigate,
  onSelectFile,
}: {
  data: V2Data;
  files: ReviewFile[];
  selectedFilePath?: string | null;
  selectedTurnLabel: string;
  text: V2Copy;
  onNavigate: (context: PartialReviewContext) => void;
  onSelectFile: (change: FileChange) => void;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"all" | FileChangeStatus>("all");
  const visibleFiles = files.filter((file) => {
    const normalized = query.trim().toLowerCase();
    const matchesQuery = !normalized || file.path.toLowerCase().includes(normalized);
    const matchesStatus = status === "all" || file.status === status;
    return matchesQuery && matchesStatus;
  });
  const fileGroups = useMemo(() => groupTurnFiles(visibleFiles), [visibleFiles]);
  const diffLines = data.selectedDiff?.hunks.flatMap((hunk) => [hunk.header, ...hunk.lines]).slice(0, 12) ?? [];
  function openGroup(file: ReviewFile) {
    onSelectFile(file);
    onNavigate({ filePath: file.path, view: "changes" });
  }

  return (
    <aside className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)_244px] overflow-hidden rounded-xl border border-border bg-panel shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="border-b border-border p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">{text.workspace.overview.fileImpact}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{selectedTurnLabel}</p>
          </div>
          <button
            className="rounded-md border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-muted"
            onClick={() => onNavigate({ filePath: selectedFilePath ?? data.selectedDiff?.path, view: "changes" })}
            type="button"
          >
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
              className={cn("rounded-md px-2 py-1 text-xs", status === item ? "bg-selected text-foreground" : "text-muted-foreground hover:bg-muted")}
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
        <div className="grid gap-2">
          {fileGroups.map((group) => (
            <FileImpactGroupCard
              active={group.files.some((file) => file.path === selectedFilePath)}
              files={group.files}
              key={group.id}
              label={group.label}
              text={text}
              onOpen={() => openGroup(group.files[0])}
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

function FileImpactGroupCard({ active, files, label, text, onOpen }: { active?: boolean; files: ReviewFile[]; label: string; text: V2Copy; onOpen: () => void }) {
  const stats = fileStats(files);
  const samples = files.slice(0, 3);
  return (
    <button
      className={cn(
        "w-full rounded-lg border p-3 text-left text-xs",
        active ? "border-border bg-selected border-l-2 border-l-accent" : "border-border bg-background hover:bg-muted",
      )}
      onClick={onOpen}
      type="button"
    >
      <span className="mb-2 flex items-center justify-between gap-2">
        <span className="font-semibold text-foreground">{label}</span>
        <StatusBadge dot={false} tone={stats.deleted ? "danger" : stats.untracked ? "warning" : "primary"}>{stats.total}</StatusBadge>
      </span>
      <span className="mb-2 block font-mono text-[11px]">
        <span className="text-success">+{stats.additions}</span> <span className="text-danger">-{stats.deletions}</span>
      </span>
      <span className="space-y-1">
        {samples.map((file) => (
          <span className="grid grid-cols-[minmax(0,1fr)_auto] gap-2" key={file.path}>
            <span className="truncate font-mono text-muted-foreground">{fileName(file.path)}</span>
            <span className="font-mono text-muted-foreground">{fileStatusCode(file.status)}</span>
          </span>
        ))}
        {files.length > samples.length ? <span className="block text-muted-foreground">+{text.workspace.overview.moreFiles.replace("{count}", String(files.length - samples.length))}</span> : null}
      </span>
    </button>
  );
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

