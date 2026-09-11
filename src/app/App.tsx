import { useEffect, useMemo, useRef, useState } from "react";
import { useCleanup } from "../features/cleanup/useCleanup";
import { useCommitSuggestion } from "../features/commit/useCommitSuggestion";
import { useSummary } from "../features/summary/useSummary";
import { useTasks } from "../features/timeline/useTasks";
import { V2Workbench } from "../features/workspace/V2Workbench";
import { WorkspaceEntryScreen } from "../features/workspace/WorkspaceEntryScreen";
import { demoV2Data } from "../features/workspace/v2DemoData";
import { buildLiveV2Data, type ThemeMode } from "../features/workspace/v2Model";
import { deriveWorkspaceEntryState } from "../features/workspace/workspaceEntryModel";
import { useReviewSessions } from "../features/workspace/useReviewSessions";
import { useRepositoryWorkspace } from "../features/workspace/useRepositoryWorkspace";
import { useBranchCycleWorkspace } from "../features/workspace/useBranchCycleWorkspace";
import { getAppHealth } from "../lib/tauri/app";
import { hasTauriRuntime } from "../lib/tauri/invoke";
import { openProjectDirectory } from "../lib/tauri/dialog";
import { type Language } from "../lib/i18n/copy";
import { v2Copy } from "../lib/i18n/v2Copy";
import type { AppHealth } from "../types/contracts";
import { useProjectDrop } from "../features/workspace/useProjectDrop";

export function App() {
  const [health, setHealth] = useState<AppHealth | null>(null);
  const [language, setLanguageState] = useState<Language>(() => readLanguagePreference());
  const [theme, setThemeState] = useState<ThemeMode>(() => readThemePreference());
  const workspace = useRepositoryWorkspace();
  const tasks = useTasks();
  const summary = useSummary();
  const cleanup = useCleanup();
  const commit = useCommitSuggestion();
  const reviewSessions = useReviewSessions(workspace.repositoryPath);
  const { loadGitBranchCycle, repositoryStatus } = workspace;
  const initialRepositoryLoadStarted = useRef(false);
  const branchCycleLoadKey = useRef("");
  const [projectDropMessage, setProjectDropMessage] = useState<string | null>(null);
  const [demoRequested, setDemoRequested] = useState(false);

  useEffect(() => {
    void getAppHealth().then(setHealth).catch(() => {
      setHealth({
        appName: "ADW",
        version: "unavailable",
        runtime: hasTauriRuntime() ? "tauri" : "browser-preview",
      });
    });
  }, []);

  function setLanguage(languageValue: Language) {
    window.localStorage.setItem("adw.language", languageValue);
    setLanguageState(languageValue);
  }

  function setTheme(themeValue: ThemeMode) {
    window.localStorage.setItem("adw.theme", themeValue);
    setThemeState(themeValue);
  }

  useEffect(() => {
    if (initialRepositoryLoadStarted.current) {
      return;
    }

    initialRepositoryLoadStarted.current = true;
    void workspace.refreshRepository();
    void tasks.refresh();
    void reviewSessions.refresh();
  }, [reviewSessions, tasks, workspace]);

  useEffect(() => {
    const status = repositoryStatus;
    if (!status) return;
    const capturedBaseCommit = reviewSessions.sessions
      .filter((session) => session.branch === status.branch)
      .slice()
      .sort((first, second) => first.updatedAt.localeCompare(second.updatedAt))[0]?.baseCommit;
    const key = `${status.path}:${status.branch}:${status.head}:${capturedBaseCommit ?? ""}`;
    if (branchCycleLoadKey.current === key) return;
    branchCycleLoadKey.current = key;
    void loadGitBranchCycle(status.branch, capturedBaseCommit);
  }, [loadGitBranchCycle, repositoryStatus, reviewSessions.sessions]);

  const selectedReviewSession = reviewSessions.selectedSession?.id === reviewSessions.selectedSessionId ? reviewSessions.selectedSession : null;
  const liveData = useMemo(() => buildLiveV2Data({
    cleanup: cleanup.data,
    commit: commit.data,
    repositoryPath: workspace.repositoryPath,
    gitVisualization: workspace.gitVisualization,
    repositoryStatus: workspace.repositoryStatus,
    reviewSessions: reviewSessions.sessions,
    selectedReviewSession,
    selectedReviewSessionId: reviewSessions.selectedSessionId,
    selectedDiff: workspace.selectedDiff,
    selectedTask: tasks.selectedTask,
    summary: summary.data,
  }), [
    cleanup.data,
    commit.data,
    summary.data,
    tasks.selectedTask,
    workspace.repositoryPath,
    workspace.gitVisualization,
    workspace.repositoryStatus,
    workspace.selectedDiff,
    reviewSessions.sessions,
    reviewSessions.selectedSessionId,
    selectedReviewSession,
  ]);
  const entryState = useMemo(() => deriveWorkspaceEntryState({
    runtime: health?.runtime ?? null,
    demoRequested,
    repositoryPath: workspace.repositoryPath,
    repositoryStatus: workspace.status,
    repositoryError: workspace.error,
    reviewSessionStatus: reviewSessions.listStatus,
    reviewSessionError: reviewSessions.listError,
    liveData,
    demoData: demoV2Data,
  }), [
    demoRequested,
    health?.runtime,
    liveData,
    reviewSessions.listError,
    reviewSessions.listStatus,
    workspace.error,
    workspace.repositoryPath,
    workspace.status,
  ]);
  const usingDemoData = entryState.kind === "demo";
  const browserPreview = entryState.kind === "demo" && entryState.source === "browserPreview";
  const branchCycleWorkspaceScope = useMemo(() => {
    const cycle = workspace.gitBranchCycle;
    const status = workspace.repositoryStatus;
    if ((entryState.kind !== "live" && entryState.kind !== "empty") || !cycle || !status) return null;
    return {
      repositoryPath: status.path,
      branchName: cycle.branchName,
      cycleBaseCommit: cycle.baseCommit,
      headCommit: cycle.headCommit,
    };
  }, [entryState.kind, workspace.gitBranchCycle, workspace.repositoryStatus]);
  const branchCycleWorkspace = useBranchCycleWorkspace(branchCycleWorkspaceScope);

  async function openProjectPath(path: string | null) {
    if (!path) {
      return;
    }

    if (path !== workspace.repositoryPath) {
      const url = new window.URL(window.location.href);
      url.searchParams.delete("taskId"); url.searchParams.delete("conversationId");
      window.history.replaceState(null, "", url);
    }

    setDemoRequested(false);
    await workspace.refreshRepository(path);
    void tasks.refresh();
    void reviewSessions.refresh(path);
  }

  const projectDropActive = useProjectDrop(async (paths) => {
    const [path] = paths;
    setProjectDropMessage(null);
    await openProjectPath(path ?? null);
  });

  async function openProject() {
    const path = await openProjectDirectory();
    await openProjectPath(path);
  }

  async function startActivity() {
    const title = workspace.repositoryStatus?.isDirty ? "Manual Review" : "Manual Activity";
    await reviewSessions.startManual(workspace.repositoryPath, title);
    await workspace.refreshRepository();
  }

  async function importCodexActivity() {
    const url = new window.URL(window.location.href);
    url.searchParams.set("view", "session");
    window.history.replaceState(null, "", url);
    await reviewSessions.importLatestCodex(workspace.repositoryPath);
    await workspace.refreshRepository();
  }

  async function captureActivity() {
    const sessionId = reviewSessions.selectedSessionId ?? reviewSessions.selectedSession?.id ?? reviewSessions.sessions[0]?.id;
    if (!sessionId) {
      await startActivity();
      return;
    }

    await reviewSessions.captureCurrent(sessionId);
    await workspace.refreshRepository();
  }

  async function switchGitBranch(branchName: string) {
    await workspace.switchGitBranch(branchName);
    void reviewSessions.refresh(workspace.repositoryPath);
  }

  function refreshWorkspace() {
    if (browserPreview) return;
    setDemoRequested(false);
    void workspace.refreshRepository();
    void tasks.refresh();
    void reviewSessions.refresh();
  }

  if (entryState.kind !== "live" && entryState.kind !== "demo" && entryState.kind !== "empty") {
    return (
      <WorkspaceEntryScreen
        language={language}
        state={entryState}
        text={v2Copy[language]}
        theme={theme}
        onLanguageChange={setLanguage}
        onImportCodex={() => void importCodexActivity()}
        onOpenProject={() => void openProject()}
        onRetry={refreshWorkspace}
        onShowDemo={() => setDemoRequested(true)}
        onStartSession={() => void startActivity()}
        onThemeChange={setTheme}
      />
    );
  }

  const data = entryState.data;

  return (
    <V2Workbench
      key={data.repositoryPath}
      activityDetailError={reviewSessions.detailError?.message}
      activityDetailStatus={reviewSessions.detailStatus}
      activityError={reviewSessions.listError?.message}
      activityStatus={reviewSessions.listStatus}
      data={data}
      gitBranchLogError={workspace.gitBranchLogError}
      gitBranchCycle={workspace.gitBranchCycle}
      gitBranchCycleError={workspace.gitBranchCycleError}
      gitBranchCycleStatus={workspace.gitBranchCycleStatus}
      branchCycleWorkspaceRecord={branchCycleWorkspace.record}
      branchCycleWorkspaceStatus={branchCycleWorkspace.status}
      branchCycleWorkspaceError={branchCycleWorkspace.error}
      gitBranchLogs={workspace.gitBranchLogs}
      gitBranchLogStatus={workspace.gitBranchLogStatus}
      language={language}
      text={v2Copy[language]}
      theme={theme}
      onAnalyzeCleanup={() => { if (!usingDemoData) void cleanup.refresh(workspace.repositoryPath); }}
      onSaveBranchCycleWorkspace={usingDemoData ? undefined : branchCycleWorkspace.save}
      onAssignCycleBase={usingDemoData ? undefined : (commit) => {
        const status = workspace.repositoryStatus;
        if (!status) return;
        const capturedBaseCommit = reviewSessions.sessions
          .filter((session) => session.branch === status.branch)
          .slice()
          .sort((first, second) => first.updatedAt.localeCompare(second.updatedAt))[0]?.baseCommit;
        void workspace.loadGitBranchCycle(status.branch, capturedBaseCommit, commit || undefined);
      }}
      onCaptureActivity={() => { if (!usingDemoData) void captureActivity(); }}
      onGenerateSummary={() => { if (!usingDemoData) void summary.refresh(workspace.repositoryPath); }}
      onLanguageChange={setLanguage}
      onImportCodexActivity={() => { if (!usingDemoData) void importCodexActivity(); }}
      onNewActivity={() => { if (!usingDemoData) void startActivity(); }}
      onOpenProject={() => void openProject()}
      onPathChange={(path) => void openProjectPath(path)}
      onProjectDrop={(paths) => {
        const [path] = paths;
        setProjectDropMessage(null);
        void openProjectPath(path ?? null);
      }}
      onProjectDropMessageDismiss={() => setProjectDropMessage(null)}
      onProjectDropUnsupported={() => setProjectDropMessage(language === "zh" ? "请在桌面应用中拖入项目文件夹，或使用“打开项目”选择目录。" : "Use the desktop app or Open Project to choose a folder. Browser drops do not expose folder paths.")}
      onRefresh={refreshWorkspace}
      onRefreshRepository={refreshWorkspace}
      onLoadGitBranchLog={(branchName) => { if (!usingDemoData) void workspace.loadGitBranchLog(branchName); }}
      onSwitchGitBranch={(branchName) => usingDemoData ? undefined : switchGitBranch(branchName)}
      onLoadTurn={(sessionId, turnId) => {
        if (!usingDemoData) void reviewSessions.loadTurn(sessionId, turnId);
      }}
      onLoadSessionFileDiff={(sessionId, filePath, turnId) => {
        if (!usingDemoData) void reviewSessions.loadFileDiff(sessionId, filePath, turnId);
      }}
      onLoadInsight={(scope) => {
        if (!usingDemoData) void reviewSessions.loadInsight(scope);
      }}
      onPreloadSessionResources={(request) => {
        if (!usingDemoData) reviewSessions.preloadSessionResources(request);
      }}
      onEnsureActivityLoaded={() => {
        if (!usingDemoData) void reviewSessions.ensureSelectedSessionLoaded();
      }}
      onLoadActivity={(activityId) => {
        if (!usingDemoData) void reviewSessions.load(activityId);
      }}
      onLoadSessionShell={(sessionId) => {
        if (!usingDemoData) void reviewSessions.loadSessionShell(sessionId);
      }}
      onSelectFile={(change) => { if (!usingDemoData) void workspace.selectFile(change); }}
      onSelectActivity={(activityId) => reviewSessions.selectSession(activityId)}
      onSuggestCommit={() => { if (!usingDemoData) void commit.refresh(workspace.repositoryPath); }}
      onThemeChange={setTheme}
      projectDropActive={projectDropActive}
      projectDropMessage={projectDropMessage}
      insightByScopeKey={reviewSessions.insightByScopeKey}
      insightErrorByScopeKey={reviewSessions.insightErrorByScopeKey}
      insightStatusByScopeKey={reviewSessions.insightStatusByScopeKey}
      sessionFileDiffByKey={reviewSessions.fileDiffByKey}
      sessionFileDiffErrorByKey={reviewSessions.fileDiffErrorByKey}
      sessionFileDiffStatusByKey={reviewSessions.fileDiffStatusByKey}
      reviewSessions={reviewSessions.sessions}
      sessionShellById={reviewSessions.sessionShellById}
      shellErrorById={reviewSessions.shellErrorById}
      shellStatusById={reviewSessions.shellStatusById}
      turnErrorById={reviewSessions.turnErrorById}
      turnStatusById={reviewSessions.turnStatusById}
    />
  );
}

function readLanguagePreference(): Language {
  const value = window.localStorage.getItem("adw.language");
  return value === "en" || value === "zh" ? value : "zh";
}

function readThemePreference(): ThemeMode {
  const value = window.localStorage.getItem("adw.theme");
  return value === "dark" || value === "light" ? value : "light";
}
