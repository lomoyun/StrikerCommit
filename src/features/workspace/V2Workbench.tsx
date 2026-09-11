import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { UiLanguage } from "../../lib/i18n/visualCopy";
import { WorkbenchPanels } from "../../components/layout/WorkbenchPanels";
import type { Language } from "../../lib/i18n/copy";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type {
  AsyncStatus,
  AppError,
  BranchCycleWorkspaceRecord,
  BranchCycleWorkspaceState,
  FileChange,
  GitBranchCycle,
  GitCommitNode,
  ReviewSessionFileDiff,
  ReviewSessionInsight,
  ReviewSessionInsightScope,
  ReviewSessionShell,
  ReviewSessionSummary,
  SessionTurn,
  TurnEvent,
} from "../../types/contracts";
import type { ReviewDecision, ReviewFile } from "../../types/reviewSession";
import type { SessionPreloadRequest } from "./useReviewSessions";
import { FilesDrawer, Notice, TerminalPanel } from "./V2AuxiliaryPanels";
import { ReviewWorkspace } from "./V2ReviewWorkspace";
import { SideRail } from "./V2SideRail";
import { TopBar } from "./V2TopBar";
import { WorkspaceChanges } from "./WorkspaceChanges";
import { WorkspaceOverview } from "./WorkspaceOverview";
import { AgentWorkspace } from "../agent/AgentWorkspace";
import { useTllWorkspace } from "../tasks/useTllWorkspace";
import { TaskWorkspace } from "../tasks/TaskWorkspace";
import { TaskScopeBar } from "../tasks/TaskScopeBar";
import { taskScopedData } from "../tasks/taskScopeModel";
import { buildCommitPlanDraft } from "./commitProposalModel";
import {
  addContextPackItem,
  contextItemFromTurnEvent,
  contextItemFromFile,
  contextItemFromHumanNote,
  contextItemFromTurn,
  createContextPack,
  moveContextPackItem,
  recordContextItemFeedback,
  removeContextPackItem,
  type ContextItemFeedback,
  type ContextPack,
} from "./contextPackModel";
import {
  ensureCuratedReviewView,
  moveCuratedTurn,
  toggleCuratedTurn,
  type CuratedReviewView,
} from "./curatedReviewModel";
import { WorkspaceSessionList } from "./WorkspaceSessionList";
import { reviewSessionInsightScopeKey } from "./progressiveLoadingModel";
import { usefulDroppedPaths } from "./projectDropModel";
import {
  decodeReviewContextSearch,
  encodeReviewContextSearch,
  mergeReviewContext,
  parseStoredReviewContext,
  reviewContextPreferenceKey,
  reviewContextsEqual,
  sanitizeReviewContext,
  selectedTurnIdFromContext,
  serializeReviewContext,
  type ReviewContext,
  type ReviewContextView,
} from "./reviewContextModel";
import type { ReviewDiffMode, ThemeMode, V2Data } from "./v2Model";
import { selectedTurn } from "./workspaceSelectors";
import { useFactChainGlow } from "./useFactChainGlow";

export type WorkspaceView = ReviewContextView;
const contextPackPreferenceKey = "adw.contextPack.current";
const curatedEnabledPreferenceKey = "adw.curatedReview.enabled";
const curatedRawPreferenceKey = "adw.curatedReview.showRaw";
const curatedViewPreferenceKey = "adw.curatedReview.current";
const undoPlannedPreferenceKey = "adw.undoPlannedTurnIds";

export interface V2WorkbenchProps {
  activityDetailError?: string | null;
  activityDetailStatus?: AsyncStatus;
  activityError?: string | null;
  activityStatus?: AsyncStatus;
  data: V2Data;
  language: Language;
  theme: ThemeMode;
  text: V2Copy;
  gitBranchLogs?: Record<string, GitCommitNode[]>;
  gitBranchLogStatus?: AsyncStatus;
  gitBranchLogError?: AppError | null;
  gitBranchCycle?: GitBranchCycle | null;
  gitBranchCycleStatus?: AsyncStatus;
  gitBranchCycleError?: AppError | null;
  branchCycleWorkspaceRecord?: BranchCycleWorkspaceRecord | null;
  branchCycleWorkspaceStatus?: AsyncStatus;
  branchCycleWorkspaceError?: AppError | null;
  reviewSessions?: ReviewSessionSummary[];
  sessionShellById?: Record<string, ReviewSessionShell>;
  shellStatusById?: Record<string, AsyncStatus>;
  shellErrorById?: Record<string, AppError | null>;
  onLanguageChange: (language: Language) => void;
  onCaptureActivity: () => void;
  onImportCodexActivity: () => void;
  onNewActivity: () => void;
  onOpenProject: () => void;
  onProjectDrop: (paths: string[]) => void;
  onProjectDropMessageDismiss: () => void;
  onProjectDropUnsupported: () => void;
  onEnsureActivityLoaded: () => void;
  onLoadActivity: (activityId: string) => void;
  onLoadSessionShell?: (sessionId: string) => void;
  onAssignCycleBase?: (commit: string) => void;
  onSaveBranchCycleWorkspace?: (state: BranchCycleWorkspaceState) => Promise<void>;
  onSelectActivity: (activityId: string) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onPathChange: (path: string) => void;
  onRefresh: () => void;
  onRefreshRepository?: () => void;
  onSelectFile: (change: FileChange) => void;
  onLoadGitBranchLog?: (branchName: string) => void;
  onSwitchGitBranch?: (branchName: string) => Promise<void> | void;
  onLoadTurn?: (reviewSessionId: string, turnId: string) => void;
  onLoadSessionFileDiff?: (reviewSessionId: string, filePath: string, turnId?: string) => void;
  onLoadInsight?: (scope: ReviewSessionInsightScope) => void;
  onPreloadSessionResources?: (request: SessionPreloadRequest) => void;
  onReviewDecisionChange?: (path: string, decision: ReviewDecision) => void;
  onGenerateSummary: () => void;
  onAnalyzeCleanup: () => void;
  onSuggestCommit: () => void;
  projectDropActive?: boolean;
  projectDropMessage?: string | null;
  turnErrorById?: Record<string, AppError | null>;
  turnStatusById?: Record<string, AsyncStatus>;
  sessionFileDiffByKey?: Record<string, ReviewSessionFileDiff>;
  sessionFileDiffErrorByKey?: Record<string, AppError | null>;
  sessionFileDiffStatusByKey?: Record<string, AsyncStatus>;
  insightByScopeKey?: Record<string, ReviewSessionInsight>;
  insightErrorByScopeKey?: Record<string, AppError | null>;
  insightStatusByScopeKey?: Record<string, AsyncStatus>;
}

export function V2Workbench(props: V2WorkbenchProps) {
  const [browserDropActive, setBrowserDropActive] = useState(false);
  const [diffMode, setDiffMode] = useState<ReviewDiffMode>("unified");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reviewContext, setReviewContext] = useState<ReviewContext>(() => initialReviewContext(props.data.repositoryPath));
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [reviewScopeLabel, setReviewScopeLabel] = useState("Session scope");
  const [reviewScopePaths, setReviewScopePaths] = useState<string[] | null>(null);
  const [activeInsightScope, setActiveInsightScope] = useState<ReviewSessionInsightScope | null>(null);
  const [contextPack, setContextPack] = useState<ContextPack>(() => readStoredContextPack());
  const [curatedEnabled, setCuratedEnabled] = useState(() => readStoredBoolean(curatedEnabledPreferenceKey, false));
  const [curatedView, setCuratedView] = useState<CuratedReviewView | null>(() => readStoredCuratedReviewView());
  const [showRawSession, setShowRawSession] = useState(() => readStoredBoolean(curatedRawPreferenceKey, false));
  const [undoPlannedTurnIds, setUndoPlannedTurnIds] = useState<Set<string>>(() => readStoredStringSet(undoPlannedPreferenceKey));
  const [decisions, setDecisions] = useState<Record<string, ReviewDecision>>({});
  const ensuredActivityId = useRef<string | null>(null);
  const previousGitRefreshView = useRef<WorkspaceView | null>(null);
  const repositoryData = useMemo(() => applyDecisions(props.data, decisions), [decisions, props.data]);
  const tll = useTllWorkspace(props.data.repositoryPath, reviewContext.taskId, props.data.mode === "live");
  const data = useMemo(() => reviewContext.taskId ? taskScopedData(repositoryData, tll.links.filter(link => link.taskId === reviewContext.taskId)) : repositoryData, [repositoryData, reviewContext.taskId, tll.links]);
  const contextOptions = useMemo(() => reviewContextOptions(repositoryData), [repositoryData]);
  const factChainGlow = useFactChainGlow({
    sessionId: data.reviewSession.id,
    turns: data.reviewSession.turns,
    commit: props.data.commit,
  });
  const activeView = reviewContext.view;
  const selectedCommitProposalId = reviewContext.commitProposalId ?? null;
  const selectedTurnId = selectedTurnIdFromContext(reviewContext);
  const selectedFilePath = reviewContext.filePath ?? null;
  const currentTurn = selectedTurn(data, selectedTurnId);
  const onEnsureActivityLoaded = props.onEnsureActivityLoaded;
  const onLoadInsight = props.onLoadInsight;
  const onLoadActivity = props.onLoadActivity;
  const onSelectActivity = props.onSelectActivity;
  const onRefresh = props.onRefresh;
  const onRefreshRepository = props.onRefreshRepository;

  useEffect(() => {
    if (!reviewContext.taskId || tll.loading) return;
    const reviews = tll.links.filter(link => link.taskId === reviewContext.taskId && link.kind === "reviewSession");
    if (!reviews.length || reviews.some(link => link.targetId === repositoryData.selectedActivityId)) return;
    const target = reviews.find(link => repositoryData.activities.some(activity => activity.id === link.targetId));
    if (target) setReviewContext(current => ({ ...current, sessionId: target.targetId, turnId: target.turnId ?? undefined, filePath: target.filePath ?? undefined, commitProposalId: undefined }));
  }, [reviewContext.taskId, tll.loading, tll.links, repositoryData.activities, repositoryData.selectedActivityId]);

  useEffect(() => {
    setReviewContext((current) => {
      const next = sanitizeReviewContext(current, contextOptions);
      return reviewContextsEqual(current, next) ? current : next;
    });
  }, [contextOptions]);

  useEffect(() => {
    if (data.mode === "demo") return;
    const targetSessionId = reviewContext.sessionId;
    if (!targetSessionId || targetSessionId === data.selectedActivityId) return;
    if (!repositoryData.activities.some((activity) => activity.id === targetSessionId)) return;

    onSelectActivity(targetSessionId);
    ensuredActivityId.current = targetSessionId;
    onLoadActivity(targetSessionId);
  }, [repositoryData.activities, data.mode, data.selectedActivityId, onLoadActivity, onSelectActivity, reviewContext.sessionId]);

  useEffect(() => {
    window.localStorage.setItem(reviewContextPreferenceKey, serializeReviewContext(reviewContext));
    window.localStorage.setItem(`${reviewContextPreferenceKey}:${props.data.repositoryPath}`, serializeReviewContext(reviewContext));
    window.localStorage.setItem("adw.workspaceView", activeView);
    window.localStorage.setItem("adw.selectedTurnId", selectedTurnId);
    if (selectedFilePath) {
      window.localStorage.setItem("adw.session.selectedFilePath", selectedFilePath);
    }
    persistReviewContext(reviewContext);
  }, [activeView, reviewContext, selectedFilePath, selectedTurnId, props.data.repositoryPath]);

  useEffect(() => {
    window.localStorage.setItem(contextPackPreferenceKey, JSON.stringify(contextPack));
  }, [contextPack]);

  useEffect(() => {
    setCuratedView((current) => ensureCuratedReviewView(data.reviewSession, current));
  }, [data.reviewSession]);

  useEffect(() => {
    window.localStorage.setItem(curatedEnabledPreferenceKey, String(curatedEnabled));
    window.localStorage.setItem(curatedRawPreferenceKey, String(showRawSession));
    if (curatedView) {
      window.localStorage.setItem(curatedViewPreferenceKey, JSON.stringify(curatedView));
    }
  }, [curatedEnabled, curatedView, showRawSession]);

  useEffect(() => {
    window.localStorage.setItem(undoPlannedPreferenceKey, JSON.stringify([...undoPlannedTurnIds]));
  }, [undoPlannedTurnIds]);

  useEffect(() => {
    setReviewScopeLabel(currentTurn ? `Turn ${currentTurn.index}` : props.text.review.scope.session);
    setReviewScopePaths(currentTurn ? currentTurn.changedFiles.map((file) => file.path) : null);
  }, [currentTurn, props.text]);

  useEffect(() => {
    if (activeView !== "session" || !data.selectedActivityId) return;
    const scope: ReviewSessionInsightScope = currentTurn
      ? { kind: "turn", sessionId: data.reviewSession.id, turnId: currentTurn.id }
      : { kind: "session", sessionId: data.reviewSession.id };
    setActiveInsightScope(scope);
    onLoadInsight?.(scope);
  }, [activeView, currentTurn, data.reviewSession.id, data.selectedActivityId, onLoadInsight]);

  useEffect(() => {
    const previousView = previousGitRefreshView.current;
    previousGitRefreshView.current = activeView;
    if (!previousView || previousView === activeView) return;
    if (!isGitRefreshView(activeView)) return;

    (onRefreshRepository ?? onRefresh)();
  }, [activeView, onRefresh, onRefreshRepository]);

  useEffect(() => {
    if (activeView !== "session" || !data.selectedActivityId) {
      return;
    }
    if (ensuredActivityId.current === data.selectedActivityId) {
      return;
    }
    ensuredActivityId.current = data.selectedActivityId;
    onEnsureActivityLoaded();
  }, [activeView, data.selectedActivityId, onEnsureActivityLoaded]);

  function changeDecision(path: string, decision: ReviewDecision) {
    setDecisions((current) => ({ ...current, [path]: decision }));
    if (decision === "stage_candidate") {
      setNotice(props.text.danger.stage);
      factChainGlow.triggerAssigned(path);
    }
    if (decision === "delete_candidate") setNotice(props.text.danger.delete);
    props.onReviewDecisionChange?.(path, decision);
  }

  function selectFile(change: FileChange) {
    setReviewContext((current) => mergeReviewContext(current, { filePath: change.path, sessionId: data.selectedActivityId ?? data.reviewSession.id }, contextOptions));
    props.onSelectFile(change);
    if (activeView === "session") {
      const scope: ReviewSessionInsightScope = {
        kind: "file",
        sessionId: data.reviewSession.id,
        turnId: selectedTurnId === "all" ? undefined : selectedTurnId,
        filePath: change.path,
      };
      setActiveInsightScope(scope);
      onLoadInsight?.(scope);
    }
  }

  function selectTurnInSession(turnId: string) {
    setReviewContext((current) => mergeReviewContext(current, {
      sessionId: data.selectedActivityId ?? data.reviewSession.id,
      turnId: turnId === "all" ? undefined : turnId,
    }, contextOptions));
    const turn = data.reviewSession.turns.find((item) => item.id === turnId);
    const scope: ReviewSessionInsightScope = turn
      ? { kind: "turn", sessionId: data.reviewSession.id, turnId: turn.id }
      : { kind: "session", sessionId: data.reviewSession.id };
    setActiveInsightScope(scope);
    onLoadInsight?.(scope);
  }

  function openSourceTurnInSession(turnId: string, file: FileChange) {
    setReviewContext((current) => mergeReviewContext(current, {
      filePath: file.path,
      sessionId: data.selectedActivityId ?? data.reviewSession.id,
      turnId,
      view: "session",
    }, contextOptions));
    props.onSelectFile(file);
    props.onLoadTurn?.(data.reviewSession.id, turnId);
  }

  function openCommitProposalInChanges(proposalId: string, file: FileChange) {
    setReviewContext((current) => mergeReviewContext(current, {
      commitProposalId: proposalId,
      filePath: file.path,
      sessionId: data.selectedActivityId ?? data.reviewSession.id,
      view: "changes",
    }, contextOptions));
    props.onSelectFile(file);
  }

  function selectCommitProposalInChanges(proposalId: string, filePath?: string) {
    setReviewContext((current) => mergeReviewContext(current, {
      commitProposalId: proposalId,
      filePath,
      sessionId: data.selectedActivityId ?? data.reviewSession.id,
      view: "changes",
    }, contextOptions));
  }

  function saveTurnToContext(turn: SessionTurn) {
    setContextPack((current) => addContextPackItem(current, contextItemFromTurn(data.reviewSession, turn)));
  }

  function saveTurnEventToContext(turn: SessionTurn, event: TurnEvent, eventIndex: number) {
    setContextPack((current) => addContextPackItem(current, contextItemFromTurnEvent(data.reviewSession, turn, event, eventIndex)));
  }

  function saveFileToContext(file: ReviewFile, turn?: SessionTurn | null) {
    setContextPack((current) => addContextPackItem(current, contextItemFromFile(data.reviewSession, file, turn)));
  }

  function addContextNote(note: string) {
    setContextPack((current) => addContextPackItem(current, contextItemFromHumanNote(note)));
  }

  function recordContextFeedback(itemId: string, feedback: ContextItemFeedback) {
    setContextPack((current) => recordContextItemFeedback(current, itemId, feedback));
  }

  function toggleCuratedMode() {
    setCuratedEnabled((current) => !current);
    setShowRawSession(false);
    setCuratedView((current) => ensureCuratedReviewView(data.reviewSession, current));
  }

  function toggleCuratedRawSession() {
    setShowRawSession((current) => !current);
  }

  function toggleTurnInCuratedView(turnId: string) {
    setCuratedView((current) => toggleCuratedTurn(ensureCuratedReviewView(data.reviewSession, current), turnId));
    if (selectedTurnId === turnId) {
      setReviewContext((current) => mergeReviewContext(current, { turnId: undefined }, contextOptions));
    }
  }

  function moveTurnInCuratedView(turnId: string, direction: -1 | 1) {
    setCuratedView((current) => moveCuratedTurn(ensureCuratedReviewView(data.reviewSession, current), turnId, direction));
  }

  function markUndoPlanned(turnId: string) {
    setUndoPlannedTurnIds((current) => new Set([...current, turnId]));
    setNotice(props.text.review.undoPlannedNotice.replace("{turnId}", turnId));
  }

  function selectActivityInSession(activityId: string) {
    setReviewContext((current) => mergeReviewContext(current, { sessionId: activityId }, contextOptions));
    props.onSelectActivity(activityId);
    ensuredActivityId.current = activityId;
    props.onLoadActivity(activityId);
  }

  function retrySelectedActivity() {
    if (!data.selectedActivityId) return;
    ensuredActivityId.current = data.selectedActivityId;
    props.onLoadActivity(data.selectedActivityId);
  }

  function handleBrowserDrag(event: DragEvent) {
    if (!hasFileDrag(event.dataTransfer)) return;
    event.preventDefault();
    setBrowserDropActive(true);
  }

  function handleBrowserDragLeave(event: DragEvent) {
    const currentTarget = event.currentTarget as { contains: (target: unknown) => boolean };
    if (currentTarget.contains(event.relatedTarget)) return;
    setBrowserDropActive(false);
  }

  function handleBrowserDrop(event: DragEvent) {
    if (!hasFileDrag(event.dataTransfer)) return;
    event.preventDefault();
    setBrowserDropActive(false);

    const paths = usefulDroppedPaths(Array.from(event.dataTransfer.files) as Array<{ path?: string }>);
    if (paths.length) {
      props.onProjectDrop(paths);
      return;
    }
    props.onProjectDropUnsupported();
  }

  const dropActive = Boolean(props.projectDropActive || browserDropActive);

  return (
    <UiLanguage.Provider value={props.language}><div
      className="relative flex h-dvh min-h-0 flex-col overflow-hidden bg-background text-foreground"
      data-theme={props.theme}
      onDragEnter={handleBrowserDrag}
      onDragLeave={handleBrowserDragLeave}
      onDragOver={handleBrowserDrag}
      onDrop={handleBrowserDrop}
    >
      <TopBar {...props} activeView={activeView} data={repositoryData} onRefresh={() => { props.onRefresh(); void tll.reload(); }} onDrawerOpen={() => setDrawerOpen(true)} onViewChange={(view) => setReviewContext((current) => mergeReviewContext(current, { view }, contextOptions))} />
      {activeView !== "overview" && <TaskScopeBar store={tll} language={props.language} context={reviewContext} navigate={patch => setReviewContext(current => mergeReviewContext(current, patch, contextOptions))} />}
      {reviewContext.taskId && (activeView === "session" || activeView === "changes") && <div className="flex flex-wrap items-center gap-3 border-t border-border bg-panel px-4 py-2 text-xs">
        <span>{props.language === "zh" ? "人工关联范围 · 每次查看一个来源审查会话" : "Assigned scope · one source review at a time"}</span>
        <select aria-label="Task review session" className="max-w-80 border border-border bg-background p-1" value={data.activities.some(a => a.id === data.selectedActivityId) ? data.selectedActivityId ?? "" : ""} onChange={e => selectActivityInSession(e.target.value)}><option value="">{props.language === "zh" ? "在任务页关联审查证据" : "Link review evidence in Tasks"}</option>{data.activities.map(a => <option key={a.id} value={a.id}>{a.title}</option>)}</select>
        {tll.error && <span role="alert" className="text-danger">{tll.error.message}</span>}
        {tll.loading && <span>{props.language === "zh" ? "读取任务范围…" : "Loading task scope…"}</span>}
      </div>}
      <main className="min-h-0 flex-1 overflow-hidden border-y border-border">
        {activeView === "tasks" && <TaskWorkspace store={tll} language={props.language} data={repositoryData} turnId={reviewContext.turnId} filePath={reviewContext.filePath} loadReview={onEnsureActivityLoaded} navigate={patch => setReviewContext(current => mergeReviewContext(current, patch, contextOptions))} />}
        {activeView === "overview" ? (
          <WorkspaceOverview
            branchCycle={props.gitBranchCycle ?? null}
            branchCycleError={props.gitBranchCycleError}
            branchCycleStatus={props.gitBranchCycleStatus}
            workspaceRecord={props.branchCycleWorkspaceRecord}
            workspaceStatus={props.branchCycleWorkspaceStatus}
            workspaceError={props.branchCycleWorkspaceError}
            data={repositoryData}
            reviewSessions={props.reviewSessions ?? []}
            sessionShellById={props.sessionShellById ?? {}}
            shellErrorById={props.shellErrorById ?? {}}
            shellStatusById={props.shellStatusById ?? {}}
            selectedCommitProposalId={selectedCommitProposalId}
            selectedFilePath={selectedFilePath}
            selectedTurnId={selectedTurnId}
            text={props.text}
            factChainGlow={factChainGlow.glow}
            onLoadSessionShell={(sessionId) => props.onLoadSessionShell?.(sessionId)}
            onAssignCycleBase={props.onAssignCycleBase}
            onSaveWorkspace={props.onSaveBranchCycleWorkspace}
            onNavigate={(context) => setReviewContext((current) => mergeReviewContext(current, context, contextOptions))}
          />
        ) : null}

        {activeView === "session" ? (
          <WorkbenchPanels storageKey="adw.visual.review" left={<WorkspaceSessionList
                    data={data}
                    text={props.text}
                    activityError={props.activityError}
                    activityStatus={props.activityStatus}
                    onCaptureActivity={props.onCaptureActivity}
                    onImportCodexActivity={props.onImportCodexActivity}
                    onNewActivity={props.onNewActivity}
                    onSelectActivity={selectActivityInSession}
                  />} right={<SideRail
                    data={data}
                    insight={activeInsightScope ? props.insightByScopeKey?.[reviewSessionInsightScopeKey(activeInsightScope)] : undefined}
                    insightError={activeInsightScope ? props.insightErrorByScopeKey?.[reviewSessionInsightScopeKey(activeInsightScope)]?.message : null}
                    insightStatus={activeInsightScope ? props.insightStatusByScopeKey?.[reviewSessionInsightScopeKey(activeInsightScope)] : undefined}
                    scopeLabel={reviewContext.taskId ? `${reviewScopeLabel} · ${props.language === "zh" ? "分析保留完整来源会话上下文" : "Analysis retains full source review context"}` : reviewScopeLabel}
                    scopePaths={reviewScopePaths}
                    selectedTurn={currentTurn}
                    text={props.text}
                    onAnalyzeCleanup={props.onAnalyzeCleanup}
                    onGenerateSummary={props.onGenerateSummary}
                    onPreview={setNotice}
                    onSaveTurnEventToContext={saveTurnEventToContext}
                    onSuggestCommit={props.onSuggestCommit}
                  />} toolbar={<span className="text-sm font-semibold">{props.text.review.title}</span>}>
            <ReviewWorkspace
                    contextPack={contextPack}
                    curatedEnabled={curatedEnabled}
                    curatedView={curatedView}
                    data={data}
                    detailError={props.activityDetailError}
                    detailStatus={props.activityDetailStatus}
                    diffMode={diffMode}
                    selectedFilePath={selectedFilePath}
                    selectedTurnId={selectedTurnId}
                    selectedCommitProposalId={selectedCommitProposalId}
                    text={props.text}
                    turnErrorById={props.turnErrorById}
                    turnStatusById={props.turnStatusById}
                    undoPlannedTurnIds={undoPlannedTurnIds}
                    onAddContextNote={addContextNote}
                    onCuratedModeToggle={toggleCuratedMode}
                    onCuratedRawToggle={toggleCuratedRawSession}
                    onDecisionChange={changeDecision}
                    onDiffModeChange={setDiffMode}
                    onLoadFileDiff={props.onLoadSessionFileDiff}
                    onLoadTurn={props.onLoadTurn}
                    onMoveContextItem={(itemId, direction) => setContextPack((current) => moveContextPackItem(current, itemId, direction))}
                    onPreloadResources={props.onPreloadSessionResources}
                    onMarkUndoPlanned={markUndoPlanned}
                    onPreview={setNotice}
                    onOpenCommitProposal={openCommitProposalInChanges}
                    onRecordContextFeedback={recordContextFeedback}
                    onRemoveContextItem={(itemId) => setContextPack((current) => removeContextPackItem(current, itemId))}
                    onRetryLoad={retrySelectedActivity}
                    sessionFileDiffByKey={props.sessionFileDiffByKey}
                    sessionFileDiffErrorByKey={props.sessionFileDiffErrorByKey}
                    sessionFileDiffStatusByKey={props.sessionFileDiffStatusByKey}
                    onScopeChange={(label, paths) => {
                      setReviewScopeLabel(label);
                      setReviewScopePaths(paths);
                    }}
                    onSaveFileToContext={saveFileToContext}
                    onSaveTurnToContext={saveTurnToContext}
                    onSelectFile={selectFile}
                    onSelectTurn={selectTurnInSession}
                    onToggleCuratedTurn={toggleTurnInCuratedView}
                    onMoveCuratedTurn={moveTurnInCuratedView}
                    showRawSession={showRawSession}
                  />
          </WorkbenchPanels>
        ) : null}

        {activeView === "changes" ? (
          <WorkspaceChanges
            taskId={reviewContext.taskId}
            branchLogError={props.gitBranchLogError}
            branchLogs={props.gitBranchLogs}
            branchLogStatus={props.gitBranchLogStatus}
            data={data}
            diffMode={diffMode}
            selectedFilePath={selectedFilePath}
            selectedCommitProposalId={selectedCommitProposalId}
            selectedTurnId={selectedTurnId}
            text={props.text}
            onDiffModeChange={setDiffMode}
            onLoadBranchLog={props.onLoadGitBranchLog}
            onOpenSourceTurn={openSourceTurnInSession}
            onPreview={setNotice}
            onSelectCommitProposal={selectCommitProposalInChanges}
            onSelectFile={selectFile}
            onSwitchGitBranch={props.onSwitchGitBranch}
          />
        ) : null}

        {activeView === "agent" ? (
          <AgentWorkspace
            key={data.repositoryPath}
            text={props.text}
            repositoryPath={data.repositoryPath}
            taskStore={tll}
            language={props.language}
            reviewEvidence={contextPack.items}
            initialConversationId={reviewContext.conversationId}
            reviewSessionId={reviewContext.sessionId}
            turnId={reviewContext.turnId}
          />
        ) : null}
      </main>
      <TerminalPanel data={data} open={terminalOpen} text={props.text} onToggle={() => setTerminalOpen(!terminalOpen)} />
      {notice ? <Notice message={notice} onClose={() => setNotice(null)} /> : null}
      {props.projectDropMessage ? <Notice message={props.projectDropMessage} onClose={props.onProjectDropMessageDismiss} /> : null}
      {drawerOpen ? <FilesDrawer data={data} text={props.text} onClose={() => setDrawerOpen(false)} /> : null}
      {dropActive ? <ProjectDropOverlay text={props.text} /> : null}
    </div></UiLanguage.Provider>
  );
}

function hasFileDrag(dataTransfer: DragEvent["dataTransfer"]) {
  return Array.from(dataTransfer.types).includes("Files");
}

function ProjectDropOverlay({ text }: { text: V2Copy }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-50 grid place-items-center bg-background/70 p-8 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-md border border-accent bg-panel px-6 py-5 text-center shadow-lg">
        <p className="text-sm font-semibold text-foreground">{text.drop.title}</p>
        <p className="mt-2 text-xs text-muted-foreground">{text.drop.description}</p>
      </div>
    </div>
  );
}

function initialReviewContext(repositoryPath: string): ReviewContext {
  const queryContext = decodeReviewContextSearch(window.location.search);
  const perProject = window.localStorage.getItem(`${reviewContextPreferenceKey}:${repositoryPath}`);
  const legacy = parseStoredReviewContext(window.localStorage.getItem(reviewContextPreferenceKey));
  const storedContext = perProject ? parseStoredReviewContext(perProject) : { ...legacy, taskId: undefined, conversationId: undefined };
  const legacyView = window.localStorage.getItem("adw.workspaceView");
  const legacyTurnId = window.localStorage.getItem("adw.selectedTurnId");
  const legacyFilePath = window.localStorage.getItem("adw.session.selectedFilePath") ?? window.localStorage.getItem("adw.selectedFilePath") ?? undefined;
  return sanitizeReviewContext({
    filePath: legacyFilePath,
    turnId: legacyTurnId && legacyTurnId !== "all" ? legacyTurnId : undefined,
    view: isWorkspaceView(legacyView) ? legacyView : "tasks",
    ...storedContext,
    ...queryContext,
  });
}

function persistReviewContext(context: ReviewContext) {
  const url = new window.URL(window.location.href);
  const search = encodeReviewContextSearch(context, url.search);
  url.search = search;
  window.history.replaceState(null, "", url);
}

function isWorkspaceView(value: string | null): value is WorkspaceView {
  return value === "tasks" || value === "overview" || value === "session" || value === "changes" || value === "agent";
}

function isGitRefreshView(value: WorkspaceView) {
  return value === "overview" || value === "changes";
}

function readStoredContextPack(): ContextPack {
  try {
    const raw = window.localStorage.getItem(contextPackPreferenceKey);
    if (!raw) return createContextPack();
    const value: unknown = JSON.parse(raw);
    return isContextPack(value) ? value : createContextPack();
  } catch {
    return createContextPack();
  }
}

function readStoredCuratedReviewView(): CuratedReviewView | null {
  try {
    const raw = window.localStorage.getItem(curatedViewPreferenceKey);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    return isCuratedReviewView(value) ? value : null;
  } catch {
    return null;
  }
}

function readStoredBoolean(key: string, fallback: boolean) {
  const value = window.localStorage.getItem(key);
  if (value === "true") return true;
  if (value === "false") return false;
  return fallback;
}

function readStoredStringSet(key: string) {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
  } catch {
    return new Set<string>();
  }
}

function isContextPack(value: unknown): value is ContextPack {
  if (!value || typeof value !== "object") return false;
  const pack = value as Partial<ContextPack>;
  return typeof pack.id === "string"
    && typeof pack.title === "string"
    && typeof pack.createdAt === "string"
    && typeof pack.updatedAt === "string"
    && Array.isArray(pack.items);
}

function isCuratedReviewView(value: unknown): value is CuratedReviewView {
  if (!value || typeof value !== "object") return false;
  const view = value as Partial<CuratedReviewView>;
  return typeof view.id === "string"
    && typeof view.baseSessionId === "string"
    && typeof view.title === "string"
    && typeof view.createdAt === "string"
    && typeof view.updatedAt === "string"
    && Array.isArray(view.turnRefs);
}

function reviewContextOptions(data: V2Data) {
  if (data.mode === "demo") return {};
  const commitDraft = buildCommitPlanDraft({
    files: data.reviewSession.reviewFiles,
    riskAssessment: data.reviewSession.riskAssessment,
    turns: data.reviewSession.turns,
  });
  return {
    commitProposalIds: data.activitySession ? commitDraft.proposals.map((proposal) => proposal.id) : undefined,
    filePaths: data.activitySession ? data.reviewSession.reviewFiles.map((file) => file.path) : undefined,
    sessionIds: [data.reviewSession.id, data.selectedActivityId, ...data.activities.map((activity) => activity.id)].filter((value): value is string => Boolean(value)),
    turnIds: data.activitySession ? data.reviewSession.turns.map((turn) => turn.id) : undefined,
  };
}

function applyDecisions(data: V2Data, decisions: Record<string, ReviewDecision>): V2Data {
  const reviewFiles = data.reviewSession.reviewFiles.map((file) => ({ ...file, decision: decisions[file.path] ?? file.decision }));
  const recommendedFiles = reviewFiles.filter((file) => isIncluded(file.decision)).map((file) => file.path);
  const excludedFiles = reviewFiles.filter((file) => !isIncluded(file.decision)).map((file) => file.path);
  const cleanupBlocked = reviewFiles.some((file) => file.decision === "delete_candidate");
  const checklist = data.reviewSession.commitPlan.checklist.map((check) => (
    check.label === "Cleanup reviewed" ? { ...check, status: cleanupBlocked ? "warning" as const : "passed" as const } : check
  ));

  return {
    ...data,
    reviewSession: {
      ...data.reviewSession,
      status: cleanupBlocked ? "cleanup_needed" : data.reviewSession.status,
      reviewFiles,
      commitPlan: { ...data.reviewSession.commitPlan, recommendedFiles, excludedFiles, checklist },
    },
  };
}

function isIncluded(decision: ReviewDecision) {
  return decision !== "delete_candidate" && decision !== "exclude_from_commit" && decision !== "ignore";
}
