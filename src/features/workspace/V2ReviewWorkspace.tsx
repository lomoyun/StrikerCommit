import { useEffect, useMemo, useState } from "react";
import { CheckSquare, Plus, RefreshCw } from "lucide-react";
import { ResizableColumns } from "../../components/layout/ResizableColumns";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AppError, AsyncStatus, FileChange, FileDiff, ReviewSessionFileDiff, SessionTurn } from "../../types/contracts";
import type { ReviewDecision, ReviewFile, ReviewFileGroup } from "../../types/reviewSession";
import { ScopedDiffPane } from "./V2ScopedDiffPane";
import { TurnScopePanel } from "./V2TurnScopePanel";
import { filesForScope, reasonForTurnFile, TurnTimeline } from "./V2TurnTimeline";
import { nextPreloadTurnId, reviewSessionFileDiffKey } from "./progressiveLoadingModel";
import { fileStats, formatDuration, formatEpochTime, riskTone, sessionTone, shortCommit } from "./workspaceSelectors";
import type { ReviewDiffMode, V2Data } from "./v2Model";
import type { SessionPreloadRequest } from "./useReviewSessions";

const selectedSessionFilePreferenceKey = "adw.session.selectedFilePath";

interface ReviewWorkspaceProps {
  data: V2Data;
  detailError?: string | null;
  detailStatus?: AsyncStatus;
  diffMode: ReviewDiffMode;
  selectedTurnId: string;
  sessionDiff?: FileDiff | null;
  sessionDiffError?: string | null;
  sessionDiffStatus?: AsyncStatus;
  sessionFileDiffByKey?: Record<string, ReviewSessionFileDiff>;
  sessionFileDiffErrorByKey?: Record<string, AppError | null>;
  sessionFileDiffStatusByKey?: Record<string, AsyncStatus>;
  text: V2Copy;
  turnErrorById?: Record<string, AppError | null>;
  turnStatusById?: Record<string, AsyncStatus>;
  onDecisionChange: (path: string, decision: ReviewDecision) => void;
  onDiffModeChange: (mode: ReviewDiffMode) => void;
  onLoadTurn?: (reviewSessionId: string, turnId: string) => void;
  onLoadFileDiff?: (reviewSessionId: string, filePath: string, turnId?: string) => void;
  onPreloadResources?: (request: SessionPreloadRequest) => void;
  onPreview: (message: string) => void;
  onRetryLoad?: () => void;
  onScopeChange?: (label: string, paths: string[] | null) => void;
  onSelectFile: (change: FileChange) => void;
  onSelectTurn: (turnId: string) => void;
}

export function ReviewWorkspace(props: ReviewWorkspaceProps) {
  const onScopeChange = props.onScopeChange;
  const reviewFiles = useMemo(
    () => filesForScope(props.data.reviewSession.reviewFiles, props.data.reviewSession.turns, props.selectedTurnId),
    [props.data.reviewSession.reviewFiles, props.data.reviewSession.turns, props.selectedTurnId],
  );
  const selectedTurn = props.data.reviewSession.turns.find((turn) => turn.id === props.selectedTurnId) ?? null;
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(() => window.localStorage.getItem(selectedSessionFilePreferenceKey));
  const activeFilePath = reviewFiles.some((file) => file.path === selectedFilePath) ? selectedFilePath : reviewFiles[0]?.path ?? null;
  const activeDiffKey = activeFilePath ? reviewSessionFileDiffKey(props.data.reviewSession.id, activeFilePath, props.selectedTurnId === "all" ? undefined : props.selectedTurnId) : null;
  const activeSessionDiff = activeDiffKey ? props.sessionFileDiffByKey?.[activeDiffKey]?.diff ?? props.sessionDiff : props.sessionDiff;
  const activeSessionDiffStatus = activeDiffKey ? props.sessionFileDiffStatusByKey?.[activeDiffKey] ?? props.sessionDiffStatus : props.sessionDiffStatus;
  const activeSessionDiffError = activeDiffKey ? props.sessionFileDiffErrorByKey?.[activeDiffKey]?.message ?? props.sessionDiffError : props.sessionDiffError;
  const reviewSessionId = props.data.reviewSession.id;
  const scopedTurnId = props.selectedTurnId === "all" ? undefined : props.selectedTurnId;
  const nextTurnId = useMemo(
    () => nextPreloadTurnId(props.data.reviewSession.turns, props.selectedTurnId),
    [props.data.reviewSession.turns, props.selectedTurnId],
  );
  const onLoadFileDiff = props.onLoadFileDiff;
  const onPreloadResources = props.onPreloadResources;
  const selectedTurnStatus = selectedTurn ? props.turnStatusById?.[selectedTurn.id] : undefined;
  const selectedTurnError = selectedTurn ? props.turnErrorById?.[selectedTurn.id]?.message : null;
  function selectTurn(turnId: string) {
    props.onSelectTurn(turnId);
    if (turnId !== "all") {
      props.onLoadTurn?.(props.data.reviewSession.id, turnId);
    }
  }

  function selectReviewFile(change: FileChange) {
    setSelectedFilePath(change.path);
    props.onSelectFile(change);
    props.onLoadFileDiff?.(
      reviewSessionId,
      change.path,
      scopedTurnId,
    );
  }

  useEffect(() => {
    onScopeChange?.(
      selectedTurn ? `Scoped to Turn ${selectedTurn.index}` : "Session scope",
      selectedTurn ? selectedTurn.changedFiles.map((file) => file.path) : null,
    );
  }, [onScopeChange, selectedTurn]);

  useEffect(() => {
    if (!activeFilePath) return;
    window.localStorage.setItem(selectedSessionFilePreferenceKey, activeFilePath);
  }, [activeFilePath]);

  useEffect(() => {
    if (!activeFilePath) return;
    onPreloadResources?.({
      activeFiles: reviewFiles,
      nextTurnId,
      reviewSessionId,
      selectedFilePath: activeFilePath,
      selectedTurnId: props.selectedTurnId,
    });
  }, [activeFilePath, nextTurnId, onPreloadResources, props.selectedTurnId, reviewFiles, reviewSessionId]);

  const stats = reviewFiles.reduce((sum, file) => ({
    additions: sum.additions + file.additions,
    deletions: sum.deletions + file.deletions,
  }), { additions: 0, deletions: 0 });

  return (
    <section className="grid h-full min-w-0 grid-rows-[auto_minmax(0,1fr)] bg-background">
      <div>
        <ReviewHeader data={props.data} text={props.text} />
        <DetailLoadNotice error={props.detailError} status={props.detailStatus} onRetry={props.onRetryLoad} />
      </div>
      <ResizableColumns
        panels={[
          {
            id: "turns",
            label: props.text.workspace.timeline.title,
            defaultSize: 220,
            minSize: 150,
            maxSize: 360,
            children: (
              <TurnTimeline
                selectedTurnId={props.selectedTurnId}
                text={props.text}
                turnErrorById={props.turnErrorById}
                turnStatusById={props.turnStatusById}
                turns={props.data.reviewSession.turns}
                onSelectTurn={selectTurn}
              />
            ),
          },
          {
            id: "files",
            label: props.text.review.files,
            defaultSize: 250,
            minSize: 160,
            maxSize: 420,
            children: (
              <FileGroups
                cleanup={props.data.cleanup}
                commitPlan={props.data.reviewSession.commitPlan}
                files={reviewFiles}
                riskAssessment={props.data.reviewSession.riskAssessment}
                selectedTurn={selectedTurn}
                selectedTurnError={selectedTurnError}
                selectedTurnStatus={selectedTurnStatus}
                text={props.text}
                onDecisionChange={props.onDecisionChange}
                onRetryTurn={() => {
                  if (!selectedTurn) return;
                  props.onLoadTurn?.(reviewSessionId, selectedTurn.id);
                }}
                onSelectFile={selectReviewFile}
              />
            ),
          },
          {
            id: "diff",
            label: "Diff",
            defaultSize: 760,
            minSize: 300,
            children: (
              <div className="grid h-full min-h-0 grid-rows-[38px_minmax(0,1fr)] overflow-hidden">
                <ReviewToolbar diffMode={props.diffMode} fileCount={reviewFiles.length} stats={stats} text={props.text} onDiffModeChange={props.onDiffModeChange} />
                <ScopedDiffPane
                  data={props.data}
                  diffMode={props.diffMode}
                  files={reviewFiles}
                  selectedTurn={selectedTurn}
                  selectedFilePath={activeFilePath}
                  sessionDiff={activeSessionDiff}
                  sessionDiffError={activeSessionDiffError}
                  sessionDiffStatus={activeSessionDiffStatus}
                  text={props.text}
                  onPreview={props.onPreview}
                  onRetryDiff={() => {
                    if (!activeFilePath) return;
                    onLoadFileDiff?.(reviewSessionId, activeFilePath, scopedTurnId);
                  }}
                  onSelectFile={selectReviewFile}
                />
              </div>
            ),
          },
        ]}
        storageKey="adw.session.reviewColumns"
      />
    </section>
  );
}

function DetailLoadNotice({ error, status, onRetry }: { error?: string | null; status?: AsyncStatus; onRetry?: () => void }) {
  if (status !== "loading" && !error) return null;
  const tone = error ? "border-danger/30 bg-danger/10 text-danger" : "border-accent/30 bg-accent/10 text-accent";
  return (
    <div className={cn("border-b px-4 py-2 text-xs", tone)}>
      <div className="flex items-center justify-between gap-3">
        <span>{error ?? "Loading selected Session shell..."}</span>
        {error && onRetry ? (
          <button className="inline-flex h-7 items-center gap-1 rounded-md border border-current/30 px-2 text-xs" onClick={onRetry} type="button">
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        ) : null}
      </div>
      {status === "loading" ? <ShellLoadingSkeleton /> : null}
    </div>
  );
}

function ShellLoadingSkeleton() {
  return (
    <div className="mt-2 grid grid-cols-3 gap-2">
      <span className="h-1.5 animate-pulse rounded bg-current/20" />
      <span className="h-1.5 animate-pulse rounded bg-current/20" />
      <span className="h-1.5 animate-pulse rounded bg-current/20" />
    </div>
  );
}

function ReviewHeader({ data, text }: { data: V2Data; text: V2Copy }) {
  const session = data.reviewSession;
  const stats = fileStats(session.reviewFiles);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-4 border-b border-border bg-panel px-4 py-3">
      <div className="min-w-0">
        <div className="mb-3 flex min-w-0 items-center gap-2">
          <h1 className="truncate text-xl font-semibold">{data.review.title}</h1>
          <StatusBadge tone={sessionTone(session.status)}>{session.status}</StatusBadge>
          <StatusBadge tone="primary">{text.workspace.sessions.live}</StatusBadge>
        </div>
        <div className="grid max-w-5xl grid-cols-[repeat(auto-fit,minmax(118px,1fr))] gap-2 text-xs">
          <HeaderMetric label={text.workspace.sessionHeader.agent} value={session.agentSession.agentName} />
          <HeaderMetric label={text.workspace.sessionHeader.started} value={formatEpochTime(session.agentSession.startedAt)} />
          <HeaderMetric label={text.workspace.sessionHeader.duration} value={formatDuration(session.agentSession.startedAt, session.agentSession.endedAt)} />
          <HeaderMetric label={text.workspace.sessionHeader.branch} value={session.currentSnapshot.branch} mono />
          <HeaderMetric label={text.top.base} value={shortCommit(session.agentSession.baseCommit)} mono />
          <HeaderMetric label={text.top.head} value={shortCommit(session.currentSnapshot.headCommit)} mono />
          <HeaderMetric label={text.workspace.sessionHeader.files} value={`${stats.total} · +${stats.additions} -${stats.deletions}`} />
        </div>
      </div>
      <div className="flex items-start gap-2">
        <StatusBadge tone={riskTone(session.riskAssessment.level)}>{data.riskLabel}</StatusBadge>
        <StatusBadge dot={false} tone="neutral">{session.turns.length} {text.workspace.sessionHeader.turns}</StatusBadge>
      </div>
    </div>
  );
}

function HeaderMetric({ label, mono, value }: { label: string; mono?: boolean; value: string }) {
  return (
    <div className="min-w-0 rounded-md border border-border bg-background px-2 py-1.5">
      <div className="truncate text-[11px] text-muted-foreground">{label}</div>
      <div className={cn("mt-0.5 truncate font-medium text-foreground", mono && "font-mono")}>{value}</div>
    </div>
  );
}

function ReviewToolbar({
  diffMode,
  fileCount,
  stats,
  text,
  onDiffModeChange,
}: {
  diffMode: ReviewDiffMode;
  fileCount: number;
  stats: { additions: number; deletions: number };
  text: V2Copy;
  onDiffModeChange: (mode: ReviewDiffMode) => void;
}) {
  return (
    <div className="flex items-center justify-between border-b border-border bg-panel px-4 text-xs">
      <div className="flex items-center gap-5">
        <span>{text.review.files} <span className="rounded-full bg-muted px-1.5">{fileCount}</span></span>
        <span>{text.review.changes} <span className="text-accent">+{stats.additions}</span> <span className="text-red-400">-{stats.deletions}</span></span>
      </div>
      <div className="inline-flex rounded-md border border-border bg-panel p-0.5">
        <button className={diffButton(diffMode === "unified")} onClick={() => onDiffModeChange("unified")} type="button">{text.review.unified}</button>
        <button className={diffButton(diffMode === "sideBySide")} onClick={() => onDiffModeChange("sideBySide")} type="button">{text.review.sideBySide}</button>
      </div>
    </div>
  );
}

function FileGroups({
  cleanup,
  commitPlan,
  files,
  riskAssessment,
  selectedTurn,
  selectedTurnError,
  selectedTurnStatus,
  text,
  onDecisionChange,
  onRetryTurn,
  onSelectFile,
}: {
  cleanup: V2Data["cleanup"];
  commitPlan: V2Data["reviewSession"]["commitPlan"];
  files: ReviewFile[];
  riskAssessment: V2Data["reviewSession"]["riskAssessment"];
  selectedTurn: SessionTurn | null;
  selectedTurnError?: string | null;
  selectedTurnStatus?: AsyncStatus;
  text: V2Copy;
  onDecisionChange: (path: string, decision: ReviewDecision) => void;
  onRetryTurn?: () => void;
  onSelectFile: (change: FileChange) => void;
}) {
  const groups = groupReviewFiles(files);
  return (
    <aside className="workspace-scrollbar h-full min-h-0 overflow-auto border-r border-border bg-subtle p-3">
      <TurnScopePanel
        cleanup={cleanup}
        commitPlan={commitPlan}
        files={files}
        riskAssessment={riskAssessment}
        text={text}
        turn={selectedTurn}
        turnError={selectedTurnError}
        turnStatus={selectedTurnStatus}
        onRetryTurn={onRetryTurn}
      />
      {!files.length ? (
        <p className="mb-4 rounded border border-border bg-background px-3 py-2 text-xs text-muted-foreground">
          {selectedTurn ? text.review.scope.noTurnFiles : text.drawer.empty}
        </p>
      ) : null}
      {groups.map((group) => (
        <div className="mb-5" key={group.id}>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-foreground">{text.review.groups[group.id]} ({group.files.length})</h3>
            <Plus className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            {group.files.map((file) => (
              <div className="rounded-md border border-border bg-background px-1.5 py-1 hover:bg-muted" key={file.path}>
                <button className="grid w-full grid-cols-[18px_minmax(0,1fr)_auto_auto] items-center gap-2 text-left text-xs" onClick={() => onSelectFile(file)} type="button">
                  <CheckSquare className="h-3.5 w-3.5 text-accent" />
                  <span className="truncate font-mono">{shortPath(file.path)}</span>
                  <span className="text-accent">+{file.additions}</span>
                  <span className="text-red-400">-{file.deletions}</span>
                </button>
                {selectedTurn ? <p className="mt-1 truncate text-[11px] text-muted-foreground">{reasonForTurnFile(selectedTurn, file.path)}</p> : null}
                <select
                  className="mt-1 h-6 w-full rounded border border-border bg-background px-1 text-[11px] text-muted-foreground outline-none"
                  onChange={(event) => onDecisionChange(file.path, event.target.value as ReviewDecision)}
                  value={file.decision}
                >
                  {decisionOptions.map((decision) => <option key={decision} value={decision}>{text.review.decisions[decision]}</option>)}
                </select>
              </div>
            ))}
            {!group.files.length ? <p className="px-1.5 py-1 text-xs text-muted-foreground">{text.drawer.empty}</p> : null}
          </div>
        </div>
      ))}
    </aside>
  );
}

const decisionOptions: ReviewDecision[] = ["pending", "keep", "stage_candidate", "ignore", "delete_candidate", "exclude_from_commit"];

function diffButton(active: boolean) {
  return cn("h-7 rounded px-3", active ? "bg-muted text-foreground" : "text-muted-foreground");
}

function groupReviewFiles(files: ReviewFile[]) {
  const groupOrder: Array<{ id: keyof V2Copy["review"]["groups"]; group: ReviewFileGroup }> = [
    { id: "taskFiles", group: "task" },
    { id: "relatedFiles", group: "related" },
    { id: "debugFiles", group: "debug" },
    { id: "tempFiles", group: "temp" },
  ];
  return groupOrder.map((item) => ({
    id: item.id,
    files: files.filter((file) => file.group === item.group),
  }));
}

function shortPath(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}
