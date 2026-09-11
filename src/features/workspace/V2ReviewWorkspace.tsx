import { useEffect, useMemo, useState } from "react";
import { CheckSquare, ChevronDown, ChevronRight, RefreshCw } from "lucide-react";
import { ResizableColumns } from "../../components/layout/ResizableColumns";
import { useVisualCopy } from "../../lib/i18n/visualCopy";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AppError, AsyncStatus, FileChange, FileDiff, ReviewSessionFileDiff, SessionTurn } from "../../types/contracts";
import type { ReviewDecision, ReviewFile } from "../../types/reviewSession";
import { ScopedDiffPane } from "./V2ScopedDiffPane";
import { TurnScopePanel } from "./V2TurnScopePanel";
import { buildCommitPlanDraft, type CommitProposal } from "./commitProposalModel";
import { ContextPackDock } from "./ContextPackDock";
import type { ContextItemFeedback, ContextPack } from "./contextPackModel";
import {
  curatedDisclosure,
  curatedDownstreamDisclosure,
  curatedRefByTurnId,
  curatedReviewSummary,
  visibleCuratedTurns,
  type CuratedReviewView,
} from "./curatedReviewModel";
import { evidenceLabel } from "./evidenceModel";
import { filesForScope, reasonForTurnFile, TurnTimeline } from "./V2TurnTimeline";
import { GitBindingPanel } from "./GitBindingPanel";
import { buildLatestTurnUndoPlan, undoPlanCommandText, type LatestTurnUndoPlan } from "./latestTurnUndoModel";
import { nextPreloadTurnId, reviewSessionFileDiffKey } from "./progressiveLoadingModel";
import { fileExtensionLabel, groupTurnFiles, type TurnFileGroupId } from "./turnFileGroupingModel";
import { fileStats, formatDuration, formatEpochTime, groupTone, riskLabelText, riskTone, sessionTone, shortCommit } from "./workspaceSelectors";
import type { ReviewDiffMode, V2Data } from "./v2Model";
import type { SessionPreloadRequest } from "./useReviewSessions";

interface ReviewWorkspaceProps {
  contextPack: ContextPack;
  curatedEnabled: boolean;
  curatedView: CuratedReviewView | null;
  data: V2Data;
  detailError?: string | null;
  detailStatus?: AsyncStatus;
  diffMode: ReviewDiffMode;
  selectedCommitProposalId?: string | null;
  selectedTurnId: string;
  selectedFilePath?: string | null;
  sessionDiff?: FileDiff | null;
  sessionDiffError?: string | null;
  sessionDiffStatus?: AsyncStatus;
  sessionFileDiffByKey?: Record<string, ReviewSessionFileDiff>;
  sessionFileDiffErrorByKey?: Record<string, AppError | null>;
  sessionFileDiffStatusByKey?: Record<string, AsyncStatus>;
  text: V2Copy;
  turnErrorById?: Record<string, AppError | null>;
  turnStatusById?: Record<string, AsyncStatus>;
  undoPlannedTurnIds: Set<string>;
  showRawSession: boolean;
  onAddContextNote: (note: string) => void;
  onCuratedModeToggle: () => void;
  onCuratedRawToggle: () => void;
  onDecisionChange: (path: string, decision: ReviewDecision) => void;
  onDiffModeChange: (mode: ReviewDiffMode) => void;
  onLoadTurn?: (reviewSessionId: string, turnId: string) => void;
  onLoadFileDiff?: (reviewSessionId: string, filePath: string, turnId?: string) => void;
  onMoveContextItem: (itemId: string, direction: -1 | 1) => void;
  onMoveCuratedTurn: (turnId: string, direction: -1 | 1) => void;
  onMarkUndoPlanned: (turnId: string) => void;
  onPreloadResources?: (request: SessionPreloadRequest) => void;
  onPreview: (message: string) => void;
  onOpenCommitProposal: (proposalId: string, file: FileChange) => void;
  onRecordContextFeedback: (itemId: string, feedback: ContextItemFeedback) => void;
  onRemoveContextItem: (itemId: string) => void;
  onRetryLoad?: () => void;
  onSaveFileToContext: (file: ReviewFile, turn?: SessionTurn | null) => void;
  onSaveTurnToContext: (turn: SessionTurn) => void;
  onScopeChange?: (label: string, paths: string[] | null) => void;
  onSelectFile: (change: FileChange) => void;
  onSelectTurn: (turnId: string) => void;
  onToggleCuratedTurn: (turnId: string) => void;
}

export function ReviewWorkspace(props: ReviewWorkspaceProps) {
  const visual = useVisualCopy();
  const onScopeChange = props.onScopeChange;
  const [undoPanelOpen, setUndoPanelOpen] = useState(false);
  const timelineTurns = useMemo(() => (
    props.curatedEnabled && props.curatedView
      ? visibleCuratedTurns(props.data.reviewSession.turns, props.curatedView, props.showRawSession)
      : props.data.reviewSession.turns
  ), [props.curatedEnabled, props.curatedView, props.data.reviewSession.turns, props.showRawSession]);
  const scopedSessionFiles = useMemo(() => {
    if (!props.curatedEnabled || !props.curatedView || props.showRawSession) {
      return props.data.reviewSession.reviewFiles;
    }
    const paths = new Set(timelineTurns.flatMap((turn) => turn.changedFiles.map((file) => file.path)));
    return props.data.reviewSession.reviewFiles.filter((file) => paths.has(file.path));
  }, [props.curatedEnabled, props.curatedView, props.data.reviewSession.reviewFiles, props.showRawSession, timelineTurns]);
  const reviewFiles = useMemo(
    () => filesForScope(scopedSessionFiles, timelineTurns, props.selectedTurnId),
    [props.selectedTurnId, scopedSessionFiles, timelineTurns],
  );
  const selectedTurn = props.data.reviewSession.turns.find((turn) => turn.id === props.selectedTurnId) ?? null;
  const undoPlan = useMemo(() => buildLatestTurnUndoPlan({
    selectedTurnId: props.selectedTurnId,
    turns: props.data.reviewSession.turns,
  }), [props.data.reviewSession.turns, props.selectedTurnId]);
  const activeFilePath = reviewFiles.some((file) => file.path === props.selectedFilePath) ? props.selectedFilePath ?? null : reviewFiles[0]?.path ?? null;
  const activeDiffKey = activeFilePath ? reviewSessionFileDiffKey(props.data.reviewSession.id, activeFilePath, props.selectedTurnId === "all" ? undefined : props.selectedTurnId) : null;
  const activeSessionDiff = activeDiffKey ? props.sessionFileDiffByKey?.[activeDiffKey]?.diff ?? props.sessionDiff : props.sessionDiff;
  const activeSessionDiffStatus = activeDiffKey ? props.sessionFileDiffStatusByKey?.[activeDiffKey] ?? props.sessionDiffStatus : props.sessionDiffStatus;
  const activeSessionDiffError = activeDiffKey ? props.sessionFileDiffErrorByKey?.[activeDiffKey]?.message ?? props.sessionDiffError : props.sessionDiffError;
  const reviewSessionId = props.data.reviewSession.id;
  const scopedTurnId = props.selectedTurnId === "all" ? undefined : props.selectedTurnId;
  const nextTurnId = useMemo(
    () => nextPreloadTurnId(timelineTurns, props.selectedTurnId),
    [props.selectedTurnId, timelineTurns],
  );
  const curatedRefs = useMemo(() => (props.curatedView ? curatedRefByTurnId(props.curatedView) : undefined), [props.curatedView]);
  const hiddenCuratedTurns = useMemo(() => {
    if (!props.curatedEnabled || !props.curatedView || props.showRawSession) return [];
    const hiddenIds = new Set(props.curatedView.turnRefs.filter((ref) => !ref.included).map((ref) => ref.turnId));
    return props.data.reviewSession.turns.filter((turn) => hiddenIds.has(turn.id));
  }, [props.curatedEnabled, props.curatedView, props.data.reviewSession.turns, props.showRawSession]);
  const commitDraft = useMemo(() => buildCommitPlanDraft({
    files: props.data.reviewSession.reviewFiles,
    riskAssessment: props.data.reviewSession.riskAssessment,
    turns: props.data.reviewSession.turns,
  }), [props.data.reviewSession.reviewFiles, props.data.reviewSession.riskAssessment, props.data.reviewSession.turns]);
  const proposalByFile = useMemo(() => proposalMapByFile(commitDraft.proposals), [commitDraft.proposals]);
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
    props.onSelectFile(change);
    props.onLoadFileDiff?.(
      reviewSessionId,
      change.path,
      scopedTurnId,
    );
  }

  useEffect(() => {
    onScopeChange?.(
      selectedTurn ? `Turn ${selectedTurn.index}` : props.text.review.scope.session,
      selectedTurn ? selectedTurn.changedFiles.map((file) => file.path) : null,
    );
  }, [onScopeChange, props.text, selectedTurn]);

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
      <div className="max-h-[42dvh] overflow-y-auto">
        <ReviewHeader data={props.data} text={props.text} />
        <DetailLoadNotice error={props.detailError} status={props.detailStatus} text={props.text} onRetry={props.onRetryLoad} />
        <details className="border-b border-border bg-panel"><summary className="cursor-pointer px-4 py-2 text-xs text-muted-foreground">{visual.reviewResources} · {props.contextPack.items.length}</summary>
        <CuratedReviewBanner
          enabled={props.curatedEnabled}
          showRawSession={props.showRawSession}
          view={props.curatedView}
          text={props.text}
          onRawToggle={props.onCuratedRawToggle}
          onToggle={props.onCuratedModeToggle}
        />
        <ContextPackDock
          pack={props.contextPack}
          text={props.text}
          onAddNote={props.onAddContextNote}
          onMoveItem={props.onMoveContextItem}
          onRecordFeedback={props.onRecordContextFeedback}
          onRemoveItem={props.onRemoveContextItem}
        />
        </details>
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
                curatedMode={props.curatedEnabled && Boolean(props.curatedView) && !props.showRawSession}
                curatedRefByTurnId={curatedRefs}
                hiddenTurns={hiddenCuratedTurns}
                selectedTurnId={props.selectedTurnId}
                text={props.text}
                turnErrorById={props.turnErrorById}
                turnStatusById={props.turnStatusById}
                turns={timelineTurns}
                undoPlannedTurnIds={props.undoPlannedTurnIds}
                onMoveCuratedTurn={props.onMoveCuratedTurn}
                onSelectTurn={selectTurn}
                onToggleCuratedTurn={props.onToggleCuratedTurn}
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
                selectedFilePath={activeFilePath}
                selectedCommitProposalId={props.selectedCommitProposalId}
                selectedTurn={selectedTurn}
                selectedTurnError={selectedTurnError}
                selectedTurnStatus={selectedTurnStatus}
                text={props.text}
                onDecisionChange={props.onDecisionChange}
                onOpenCommitProposal={props.onOpenCommitProposal}
                onRetryTurn={() => {
                  if (!selectedTurn) return;
                  props.onLoadTurn?.(reviewSessionId, selectedTurn.id);
                }}
                onSaveFileToContext={props.onSaveFileToContext}
                onSelectFile={selectReviewFile}
                proposalByFile={proposalByFile}
              />
            ),
          },
          {
            id: "diff",
            label: props.text.activityBar.diff,
            defaultSize: 760,
            minSize: 300,
            children: (
              <div className="grid h-full min-h-0 grid-rows-[38px_minmax(0,1fr)] overflow-hidden">
                <ReviewToolbar
                  diffMode={props.diffMode}
                  fileCount={reviewFiles.length}
                  selectedTurn={selectedTurn}
                  stats={stats}
                  text={props.text}
                  undoPlan={undoPlan}
                  onDiffModeChange={props.onDiffModeChange}
                  onOpenUndoPlan={() => setUndoPanelOpen(true)}
                  onSaveTurnToContext={props.onSaveTurnToContext}
                />
                <div className="grid min-h-0 grid-rows-[auto_minmax(0,1fr)] overflow-hidden">
                  {undoPanelOpen ? (
                    <UndoPlanPanel
                      plan={undoPlan}
                      text={props.text}
                      onClose={() => setUndoPanelOpen(false)}
                      onMarkPlanned={() => {
                        if (undoPlan.selectedTurnId) {
                          props.onMarkUndoPlanned(undoPlan.selectedTurnId);
                        }
                      }}
                      onPreview={props.onPreview}
                    />
                  ) : null}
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
              </div>
            ),
          },
        ]}
        storageKey="adw.session.reviewColumns"
      />
    </section>
  );
}

function DetailLoadNotice({ error, status, onRetry, text }: { error?: string | null; status?: AsyncStatus; onRetry?: () => void; text: V2Copy }) {
  if (status !== "loading" && !error) return null;
  const tone = error ? "border-danger/30 bg-danger-soft text-danger" : "border-accent/30 bg-accent-soft text-accent";
  return (
    <div className={cn("border-b px-4 py-2 text-xs", tone)}>
      <div className="flex items-center justify-between gap-3">
        <span>{error ?? text.review.loadingSessionShell}</span>
        {error && onRetry ? (
          <button className="inline-flex h-7 items-center gap-1 rounded-md border border-current/30 px-2 text-xs" onClick={onRetry} type="button">
            <RefreshCw className="h-3.5 w-3.5" />
            {text.workspace.state.retry}
          </button>
        ) : null}
      </div>
      {status === "loading" ? <ShellLoadingSkeleton /> : null}
    </div>
  );
}

function CuratedReviewBanner({
  enabled,
  showRawSession,
  view,
  text,
  onRawToggle,
  onToggle,
}: {
  enabled: boolean;
  showRawSession: boolean;
  view: CuratedReviewView | null;
  text: V2Copy;
  onRawToggle: () => void;
  onToggle: () => void;
}) {
  if (!enabled) {
    return (
      <div className="flex items-center justify-between gap-3 border-b border-border bg-panel px-4 py-2 text-xs">
        <span className="text-muted-foreground">{text.review.rawSessionViewDesc}</span>
        <button className="h-7 rounded-md border border-border px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground" onClick={onToggle} type="button">
          {text.review.createCuratedView}
        </button>
      </div>
    );
  }

  if (!view) return null;
  const summary = curatedReviewSummary(view);
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border bg-accent/5 px-4 py-2 text-xs">
      <StatusBadge dot={false} tone="primary">{curatedDisclosure(view)}</StatusBadge>
      {summary.edited ? <StatusBadge dot={false} tone="warning">{text.review.edited}</StatusBadge> : <StatusBadge dot={false} tone="neutral">{text.review.rawOrder}</StatusBadge>}
      {summary.hiddenCount ? <span className="text-muted-foreground">{text.workspace.timeline.turnsHidden.replace("{count}", String(summary.hiddenCount))}</span> : null}
      <span className="text-muted-foreground">{curatedDownstreamDisclosure(view)}</span>
      <div className="ml-auto flex items-center gap-1">
        <button className="h-7 rounded-md border border-border px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground" onClick={onRawToggle} type="button">
          {showRawSession ? text.review.backToCurated : text.review.viewRawSession}
        </button>
        <button className="h-7 rounded-md border border-border px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground" onClick={onToggle} type="button">
          {text.review.exitCurated}
        </button>
      </div>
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
    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border bg-panel px-4 py-3">
      <div className="min-w-0">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="max-w-full truncate text-[22px] font-semibold">{data.review.title}</h1>
          <StatusBadge tone={sessionTone(session.status)}>{session.status}</StatusBadge>
          <StatusBadge tone="primary">{text.workspace.sessions.live}</StatusBadge>
        </div>
        <details className="mt-2 text-xs text-muted-foreground"><summary className="cursor-pointer">{text.workspace.sessionHeader.branch}: {session.currentSnapshot.branch} · {stats.total} {text.workspace.sessionHeader.files} · {text.review.scope.session}</summary>
        <div className="mt-3 grid max-w-5xl grid-cols-[repeat(auto-fit,minmax(118px,1fr))] gap-2 text-xs">
          <HeaderMetric label={text.workspace.sessionHeader.agent} value={session.agentSession.agentName} />
          <HeaderMetric label={text.workspace.sessionHeader.started} value={formatEpochTime(session.agentSession.startedAt)} />
          <HeaderMetric label={text.workspace.sessionHeader.duration} value={formatDuration(session.agentSession.startedAt, session.agentSession.endedAt)} />
          <HeaderMetric label={text.workspace.sessionHeader.branch} value={session.currentSnapshot.branch} mono />
          <HeaderMetric label={text.top.base} value={shortCommit(session.agentSession.baseCommit)} mono />
          <HeaderMetric label={text.top.head} value={shortCommit(session.currentSnapshot.headCommit)} mono />
          <HeaderMetric label={text.workspace.sessionHeader.files} mono value={`${stats.total} · +${stats.additions} -${stats.deletions}`} />
        </div>
        <GitBindingPanel branches={data.gitVisualization?.branches} className="mt-2" session={session} text={text} />
        </details>
      </div>
      <div className="flex items-start gap-2">
        <StatusBadge tone={riskTone(session.riskAssessment.level)}>{riskLabelText(session.riskAssessment.level, text)}</StatusBadge>
        <StatusBadge dot={false} tone="neutral">{session.turns.length} {text.workspace.sessionHeader.turns}</StatusBadge>
      </div>
    </div>
  );
}

function HeaderMetric({ label, mono, value }: { label: string; mono?: boolean; value: string }) {
  return (
    <div className="min-w-0 border-l border-border px-2 py-1.5">
      <div className="truncate text-xs text-muted-foreground">{label}</div>
      <div className={cn("mt-0.5 truncate font-medium text-foreground", mono && "font-mono")}>{value}</div>
    </div>
  );
}

function UndoPlanPanel({
  plan,
  onClose,
  onMarkPlanned,
  onPreview,
  text,
}: {
  plan: LatestTurnUndoPlan;
  onClose: () => void;
  onMarkPlanned: () => void;
  onPreview: (message: string) => void;
  text: V2Copy;
}) {
  const commandText = undoPlanCommandText(plan);
  return (
    <section className="border-b border-warning/30 bg-warning-soft px-4 py-3 text-xs">
      <div className="mb-2 flex items-start justify-between gap-3">
        <div>
          <div className="font-semibold text-foreground">{text.review.undoPanelTitle.replace("{label}", plan.turnLabel ?? text.review.selectedTurnFallback)}</div>
          <p className="mt-1 text-muted-foreground">{text.review.undoPanelDesc}</p>
        </div>
        <button className="h-7 rounded-md border border-border px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground" onClick={onClose} type="button">
          {text.drawer.close}
        </button>
      </div>
      {plan.blockedReasons.length ? (
        <div className="rounded-md border border-danger/30 bg-danger-soft p-2 text-danger">
          {plan.blockedReasons.map((reason) => <p key={reason}>{reason}</p>)}
        </div>
      ) : (
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_260px]">
          <pre className="workspace-scrollbar max-h-40 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-[11px] leading-5 text-foreground">{commandText}</pre>
          <div className="space-y-2">
            <div className="rounded-md bg-subtle p-2">
              <div className="mb-1 font-medium">{text.review.impactFiles}</div>
              {plan.files.map((file) => (
                <div className="flex items-center justify-between gap-2 text-muted-foreground" key={file.path}>
                  <span className="truncate font-mono">{file.path}</span>
                  <span>{file.commandKind}</span>
                </div>
              ))}
            </div>
            <div className="rounded-md bg-subtle p-2 text-muted-foreground">
              {text.review.recoveryLabel}<span className="font-mono text-foreground">{plan.recoveryCommand}</span>
            </div>
          </div>
        </div>
      )}
      {plan.warnings.map((warning) => <p className="mt-2 text-muted-foreground" key={warning}>- {warning}</p>)}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          className="h-7 rounded-md border border-border bg-background px-2 text-xs hover:bg-muted"
          disabled={!commandText}
          onClick={() => {
            void window.navigator.clipboard?.writeText(commandText);
            onPreview(text.clipboard.undoCopied);
          }}
          type="button"
        >
          {text.review.copyCommands}
        </button>
        <button className="h-7 rounded-md border border-border bg-background px-2 text-xs hover:bg-muted" disabled={plan.eligibility !== "eligible"} onClick={onMarkPlanned} type="button">
          {text.review.markUndoPlanned}
        </button>
      </div>
    </section>
  );
}

function ReviewToolbar({
  diffMode,
  fileCount,
  selectedTurn,
  stats,
  text,
  undoPlan,
  onDiffModeChange,
  onOpenUndoPlan,
  onSaveTurnToContext,
}: {
  diffMode: ReviewDiffMode;
  fileCount: number;
  selectedTurn: SessionTurn | null;
  stats: { additions: number; deletions: number };
  text: V2Copy;
  undoPlan: LatestTurnUndoPlan;
  onDiffModeChange: (mode: ReviewDiffMode) => void;
  onOpenUndoPlan: () => void;
  onSaveTurnToContext: (turn: SessionTurn) => void;
}) {
  return (
    <div className="workspace-scrollbar flex min-w-0 items-center justify-between gap-3 overflow-x-auto whitespace-nowrap border-b border-border bg-panel px-4 text-xs">
      <div className="flex shrink-0 items-center gap-5">
        <span>{text.review.files} <span className="rounded-full bg-muted px-1.5 font-mono">{fileCount}</span></span>
        <span>{text.review.changes} <span className="font-mono text-accent">+{stats.additions}</span> <span className="font-mono text-danger">-{stats.deletions}</span></span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {selectedTurn ? (
          <button className="h-7 rounded-md border border-border px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground" onClick={() => onSaveTurnToContext(selectedTurn)} type="button">
            {text.review.saveTurn}
          </button>
        ) : null}
        {selectedTurn ? (
          <button
            className={cn(
              "h-7 rounded-md border px-2 text-xs",
              undoPlan.eligibility === "eligible" ? "border-warning/40 bg-warning-soft text-warning hover:bg-warning/15" : "border-border text-muted-foreground opacity-60",
            )}
            disabled={undoPlan.eligibility !== "eligible"}
            onClick={onOpenUndoPlan}
            title={undoPlan.eligibility === "eligible" ? text.review.undoEligibleTitle : text.review.undoIneligibleTitle}
            type="button"
          >
            {undoPlan.eligibility === "eligible" ? text.review.undoLatest : text.review.notLatestTurn}
          </button>
        ) : null}
        <div className="inline-flex rounded-md border border-border bg-panel p-0.5">
          <button className={diffButton(diffMode === "unified")} onClick={() => onDiffModeChange("unified")} type="button">{text.review.unified}</button>
          <button className={diffButton(diffMode === "sideBySide")} onClick={() => onDiffModeChange("sideBySide")} type="button">{text.review.sideBySide}</button>
        </div>
      </div>
    </div>
  );
}

function FileGroups({
  cleanup,
  commitPlan,
  files,
  riskAssessment,
  selectedFilePath,
  selectedCommitProposalId,
  selectedTurn,
  selectedTurnError,
  selectedTurnStatus,
  text,
  onDecisionChange,
  onOpenCommitProposal,
  onRetryTurn,
  onSaveFileToContext,
  onSelectFile,
  proposalByFile,
}: {
  cleanup: V2Data["cleanup"];
  commitPlan: V2Data["reviewSession"]["commitPlan"];
  files: ReviewFile[];
  riskAssessment: V2Data["reviewSession"]["riskAssessment"];
  selectedFilePath?: string | null;
  selectedCommitProposalId?: string | null;
  selectedTurn: SessionTurn | null;
  selectedTurnError?: string | null;
  selectedTurnStatus?: AsyncStatus;
  text: V2Copy;
  onDecisionChange: (path: string, decision: ReviewDecision) => void;
  onOpenCommitProposal: (proposalId: string, file: FileChange) => void;
  onRetryTurn?: () => void;
  onSaveFileToContext: (file: ReviewFile, turn?: SessionTurn | null) => void;
  onSelectFile: (change: FileChange) => void;
  proposalByFile: Map<string, CommitProposal>;
}) {
  const groups = groupTurnFiles(files);
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  function toggleGroup(groupId: string) {
    setCollapsedGroups((current) => (current.includes(groupId) ? current.filter((id) => id !== groupId) : [...current, groupId]));
  }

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
          <button className="mb-2 flex w-full items-center justify-between rounded px-1 py-1 text-xs hover:bg-muted" onClick={() => toggleGroup(group.id)} type="button">
            <span className="inline-flex items-center gap-2 font-semibold text-foreground">
              <span className={cn("h-2 w-2 rounded-full", groupDotClass(group.id))} />
              {group.label} ({group.files.length})
            </span>
            {collapsedGroups.includes(group.id) ? <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" /> : <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />}
          </button>
          <div className={cn("space-y-1", collapsedGroups.includes(group.id) && "hidden")}>
            {group.files.map((file) => (
              <SessionFileCard
                file={file}
                key={file.path}
                proposal={proposalByFile.get(file.path)}
                proposalSelected={selectedCommitProposalId === proposalByFile.get(file.path)?.id}
                selected={selectedFilePath === file.path}
                selectedTurn={selectedTurn}
                text={text}
                onDecisionChange={onDecisionChange}
                onOpenCommitProposal={onOpenCommitProposal}
                onSaveFileToContext={onSaveFileToContext}
                onSelectFile={onSelectFile}
              />
            ))}
            {!group.files.length ? <p className="px-1.5 py-1 text-xs text-muted-foreground">{text.drawer.empty}</p> : null}
          </div>
        </div>
      ))}
    </aside>
  );
}

// Tailwind bg-* class for the file-group header dot. Derived from groupTone so
// the dot stays in sync with the semantic tone mapping. Keep in sync with
// dotTones in StatusBadge.tsx if a tone's solid color ever changes.
function groupDotClass(id: TurnFileGroupId): string {
  const tone = groupTone(id);
  return {
    neutral: "bg-muted-foreground",
    primary: "bg-accent",
    success: "bg-success",
    warning: "bg-warning",
    danger: "bg-danger",
    muted: "bg-tertiary-foreground",
    purple: "bg-violet-500",
    amber: "bg-amber",
  }[tone];
}

function SessionFileCard({
  file,
  proposal,
  proposalSelected,
  selected,
  selectedTurn,
  text,
  onDecisionChange,
  onOpenCommitProposal,
  onSaveFileToContext,
  onSelectFile,
}: {
  file: ReviewFile;
  proposal?: CommitProposal;
  proposalSelected?: boolean;
  selected?: boolean;
  selectedTurn: SessionTurn | null;
  text: V2Copy;
  onDecisionChange: (path: string, decision: ReviewDecision) => void;
  onOpenCommitProposal: (proposalId: string, file: FileChange) => void;
  onSaveFileToContext: (file: ReviewFile, turn?: SessionTurn | null) => void;
  onSelectFile: (change: FileChange) => void;
}) {
  return (
    <div className={cn("rounded-md border px-1.5 py-1 hover:bg-muted", selected ? "border-border bg-selected border-l-2 border-l-accent" : "border-border bg-background")}>
      <button className="grid w-full grid-cols-[18px_minmax(0,1fr)_auto_auto_auto] items-center gap-2 text-left text-xs" onClick={() => onSelectFile(file)} type="button">
        <CheckSquare className="h-3.5 w-3.5 text-accent" />
        <span className="truncate font-mono">{shortPath(file.path)}</span>
        <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground">{fileExtensionLabel(file.path)}</span>
        <span className="font-mono text-accent">+{file.additions}</span>
        <span className="font-mono text-danger">-{file.deletions}</span>
      </button>
      {selectedTurn ? <p className="mt-1 truncate text-[11px] text-muted-foreground">{reasonForTurnFile(selectedTurn, file.path) ?? text.workspace.timeline.linkedToTurn}</p> : null}
      {proposal ? (
        <button
          className={cn(
            "mt-1 flex h-6 w-full items-center justify-between gap-2 rounded border px-2 text-left text-[11px]",
            proposalSelected ? "border-border bg-selected text-foreground" : "border-border bg-subtle text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
          onClick={() => onOpenCommitProposal(proposal.id, file)}
          type="button"
        >
          <span className="truncate">{proposal.message}</span>
          <span className="shrink-0">{evidenceLabel(proposal.evidenceLevel)}</span>
        </button>
      ) : null}
      <button
        className="mt-1 h-6 w-full rounded border border-border bg-subtle px-2 text-left text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
        onClick={() => onSaveFileToContext(file, selectedTurn)}
        type="button"
      >
        {text.review.saveFileToContext}
      </button>
      <select
        className="mt-1 h-6 w-full rounded border border-border bg-background px-1 text-[11px] text-muted-foreground outline-none"
        onChange={(event) => onDecisionChange(file.path, event.target.value as ReviewDecision)}
        value={file.decision}
      >
        {decisionOptions.map((decision) => <option key={decision} value={decision}>{text.review.decisions[decision]}</option>)}
      </select>
    </div>
  );
}

function proposalMapByFile(proposals: CommitProposal[]) {
  const map = new Map<string, CommitProposal>();
  proposals.forEach((proposal) => proposal.files.forEach((path) => map.set(path, proposal)));
  return map;
}

const decisionOptions: ReviewDecision[] = ["pending", "keep", "stage_candidate", "ignore", "delete_candidate", "exclude_from_commit"];

function diffButton(active: boolean) {
  return cn("h-7 rounded px-3", active ? "bg-muted text-foreground" : "text-muted-foreground");
}

function shortPath(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}
