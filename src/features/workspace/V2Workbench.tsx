import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { ResizableColumns } from "../../components/layout/ResizableColumns";
import type { Language } from "../../lib/i18n/copy";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type {
  AsyncStatus,
  AppError,
  FileChange,
  GitCommitNode,
  ReviewSessionFileDiff,
  ReviewSessionInsight,
  ReviewSessionInsightScope,
} from "../../types/contracts";
import type { ReviewDecision } from "../../types/reviewSession";
import type { SessionPreloadRequest } from "./useReviewSessions";
import { FilesDrawer, Notice, TerminalPanel } from "./V2AuxiliaryPanels";
import { ReviewWorkspace } from "./V2ReviewWorkspace";
import { SideRail } from "./V2SideRail";
import { TopBar } from "./V2TopBar";
import { WorkspaceChanges } from "./WorkspaceChanges";
import { WorkspaceOverview } from "./WorkspaceOverview";
import { WorkspaceSessionList } from "./WorkspaceSessionList";
import { reviewSessionInsightScopeKey } from "./progressiveLoadingModel";
import { usefulDroppedPaths } from "./projectDropModel";
import type { ReviewDiffMode, ThemeMode, V2Data } from "./v2Model";
import { selectedTurn } from "./workspaceSelectors";

export type WorkspaceView = "overview" | "session" | "changes";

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
  onSelectActivity: (activityId: string) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onPathChange: (path: string) => void;
  onRefresh: () => void;
  onSelectFile: (change: FileChange) => void;
  onLoadGitBranchLog?: (branchName: string) => void;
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
  const [activeView, setActiveView] = useState<WorkspaceView>(() => initialWorkspaceView());
  const [selectedTurnId, setSelectedTurnId] = useState<string>(() => window.localStorage.getItem("adw.selectedTurnId") ?? "all");
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [reviewScopeLabel, setReviewScopeLabel] = useState("Session scope");
  const [reviewScopePaths, setReviewScopePaths] = useState<string[] | null>(null);
  const [activeInsightScope, setActiveInsightScope] = useState<ReviewSessionInsightScope | null>(null);
  const [decisions, setDecisions] = useState<Record<string, ReviewDecision>>({});
  const ensuredActivityId = useRef<string | null>(null);
  const data = useMemo(() => applyDecisions(props.data, decisions), [decisions, props.data]);
  const currentTurn = selectedTurn(data, selectedTurnId);
  const onEnsureActivityLoaded = props.onEnsureActivityLoaded;
  const onLoadInsight = props.onLoadInsight;

  useEffect(() => {
    window.localStorage.setItem("adw.workspaceView", activeView);
    persistWorkspaceView(activeView);
  }, [activeView]);

  useEffect(() => {
    window.localStorage.setItem("adw.selectedTurnId", selectedTurnId);
    if (selectedTurnId !== "all" && !data.reviewSession.turns.some((turn) => turn.id === selectedTurnId)) {
      setSelectedTurnId("all");
    }
  }, [data.reviewSession.turns, selectedTurnId]);

  useEffect(() => {
    setReviewScopeLabel(currentTurn ? `Turn ${currentTurn.index}` : "Session scope");
    setReviewScopePaths(currentTurn ? currentTurn.changedFiles.map((file) => file.path) : null);
  }, [currentTurn]);

  useEffect(() => {
    if (activeView !== "session" || !data.selectedActivityId) return;
    const scope: ReviewSessionInsightScope = currentTurn
      ? { kind: "turn", sessionId: data.reviewSession.id, turnId: currentTurn.id }
      : { kind: "session", sessionId: data.reviewSession.id };
    setActiveInsightScope(scope);
    onLoadInsight?.(scope);
  }, [activeView, currentTurn, data.reviewSession.id, data.selectedActivityId, onLoadInsight]);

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
    if (decision === "stage_candidate") setNotice(props.text.danger.stage);
    if (decision === "delete_candidate") setNotice(props.text.danger.delete);
    props.onReviewDecisionChange?.(path, decision);
  }

  function selectFile(change: FileChange) {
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
    setSelectedTurnId(turnId);
    const turn = data.reviewSession.turns.find((item) => item.id === turnId);
    const scope: ReviewSessionInsightScope = turn
      ? { kind: "turn", sessionId: data.reviewSession.id, turnId: turn.id }
      : { kind: "session", sessionId: data.reviewSession.id };
    setActiveInsightScope(scope);
    onLoadInsight?.(scope);
  }

  function selectActivityInSession(activityId: string) {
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
    <div
      className="relative flex h-screen min-h-[720px] flex-col bg-background text-foreground"
      data-theme={props.theme}
      onDragEnter={handleBrowserDrag}
      onDragLeave={handleBrowserDragLeave}
      onDragOver={handleBrowserDrag}
      onDrop={handleBrowserDrop}
    >
      <TopBar {...props} activeView={activeView} data={data} onDrawerOpen={() => setDrawerOpen(true)} onViewChange={setActiveView} />
      <main className="min-h-0 flex-1 overflow-hidden border-y border-border">
        {activeView === "overview" ? (
          <WorkspaceOverview
            data={data}
            selectedTurnId={selectedTurnId}
            text={props.text}
            onNavigate={setActiveView}
            onSelectActivity={props.onSelectActivity}
            onSelectFile={selectFile}
            onSelectTurn={selectTurnInSession}
          />
        ) : null}

        {activeView === "session" ? (
          <ResizableColumns
            className="bg-background"
            panels={[
              {
                id: "sessions",
                label: props.text.workspace.sessions.title,
                defaultSize: 280,
                minSize: 220,
                maxSize: 420,
                children: (
                  <WorkspaceSessionList
                    data={data}
                    text={props.text}
                    activityError={props.activityError}
                    activityStatus={props.activityStatus}
                    onCaptureActivity={props.onCaptureActivity}
                    onImportCodexActivity={props.onImportCodexActivity}
                    onNewActivity={props.onNewActivity}
                    onSelectActivity={selectActivityInSession}
                  />
                ),
              },
              {
                id: "workspace",
                label: props.text.review.title,
                defaultSize: 900,
                minSize: 620,
                children: (
                  <ReviewWorkspace
                    data={data}
                    detailError={props.activityDetailError}
                    detailStatus={props.activityDetailStatus}
                    diffMode={diffMode}
                    selectedTurnId={selectedTurnId}
                    text={props.text}
                    turnErrorById={props.turnErrorById}
                    turnStatusById={props.turnStatusById}
                    onDecisionChange={changeDecision}
                    onDiffModeChange={setDiffMode}
                    onLoadFileDiff={props.onLoadSessionFileDiff}
                    onLoadTurn={props.onLoadTurn}
                    onPreloadResources={props.onPreloadSessionResources}
                    onPreview={setNotice}
                    onRetryLoad={retrySelectedActivity}
                    sessionFileDiffByKey={props.sessionFileDiffByKey}
                    sessionFileDiffErrorByKey={props.sessionFileDiffErrorByKey}
                    sessionFileDiffStatusByKey={props.sessionFileDiffStatusByKey}
                    onScopeChange={(label, paths) => {
                      setReviewScopeLabel(label);
                      setReviewScopePaths(paths);
                    }}
                    onSelectFile={selectFile}
                    onSelectTurn={selectTurnInSession}
                  />
                ),
              },
              {
                id: "insight",
                label: props.text.insight.title,
                defaultSize: 340,
                minSize: 280,
                maxSize: 460,
                children: (
                  <SideRail
                    data={data}
                    insight={activeInsightScope ? props.insightByScopeKey?.[reviewSessionInsightScopeKey(activeInsightScope)] : undefined}
                    insightError={activeInsightScope ? props.insightErrorByScopeKey?.[reviewSessionInsightScopeKey(activeInsightScope)]?.message : null}
                    insightStatus={activeInsightScope ? props.insightStatusByScopeKey?.[reviewSessionInsightScopeKey(activeInsightScope)] : undefined}
                    scopeLabel={reviewScopeLabel}
                    scopePaths={reviewScopePaths}
                    selectedTurn={currentTurn}
                    text={props.text}
                    onAnalyzeCleanup={props.onAnalyzeCleanup}
                    onGenerateSummary={props.onGenerateSummary}
                    onPreview={setNotice}
                    onSuggestCommit={props.onSuggestCommit}
                  />
                ),
              },
            ]}
            storageKey="adw.session.mainColumns"
          />
        ) : null}

        {activeView === "changes" ? (
          <WorkspaceChanges
            data={data}
            diffMode={diffMode}
            selectedTurnId={selectedTurnId}
            text={props.text}
            onDiffModeChange={setDiffMode}
            onPreview={setNotice}
            onSelectFile={selectFile}
          />
        ) : null}
      </main>
      <TerminalPanel data={data} open={terminalOpen} text={props.text} onToggle={() => setTerminalOpen(!terminalOpen)} />
      {notice ? <Notice message={notice} onClose={() => setNotice(null)} /> : null}
      {props.projectDropMessage ? <Notice message={props.projectDropMessage} onClose={props.onProjectDropMessageDismiss} /> : null}
      {drawerOpen ? <FilesDrawer data={data} text={props.text} onClose={() => setDrawerOpen(false)} /> : null}
      {dropActive ? <ProjectDropOverlay /> : null}
    </div>
  );
}

function hasFileDrag(dataTransfer: DragEvent["dataTransfer"]) {
  return Array.from(dataTransfer.types).includes("Files");
}

function ProjectDropOverlay() {
  return (
    <div className="pointer-events-none absolute inset-0 z-50 grid place-items-center bg-background/70 p-8 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-md border border-accent bg-panel px-6 py-5 text-center shadow-lg">
        <p className="text-sm font-semibold text-foreground">Drop folder to open project</p>
        <p className="mt-2 text-xs text-muted-foreground">Release the project folder to load repository status, branches, sessions, and diffs.</p>
      </div>
    </div>
  );
}

function initialWorkspaceView(): WorkspaceView {
  const params = new window.URLSearchParams(window.location.search);
  const queryView = params.get("view");
  if (isWorkspaceView(queryView)) return queryView;
  const storedView = window.localStorage.getItem("adw.workspaceView");
  return isWorkspaceView(storedView) ? storedView : "overview";
}

function persistWorkspaceView(view: WorkspaceView) {
  const url = new window.URL(window.location.href);
  url.searchParams.set("view", view);
  window.history.replaceState(null, "", url);
}

function isWorkspaceView(value: string | null): value is WorkspaceView {
  return value === "overview" || value === "session" || value === "changes";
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
