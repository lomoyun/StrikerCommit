import { useEffect, useMemo, useRef, useState } from "react";
import { useCleanup } from "../features/cleanup/useCleanup";
import { useCommitSuggestion } from "../features/commit/useCommitSuggestion";
import { useSummary } from "../features/summary/useSummary";
import { useTasks } from "../features/timeline/useTasks";
import { V2Workbench } from "../features/workspace/V2Workbench";
import { demoV2Data } from "../features/workspace/v2DemoData";
import { buildLiveV2Data, type ThemeMode } from "../features/workspace/v2Model";
import { useReviewSessions } from "../features/workspace/useReviewSessions";
import { useRepositoryWorkspace } from "../features/workspace/useRepositoryWorkspace";
import { getAppHealth } from "../lib/tauri/app";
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
  const initialRepositoryLoadStarted = useRef(false);
  const [projectDropMessage, setProjectDropMessage] = useState<string | null>(null);

  useEffect(() => {
    void getAppHealth().then(setHealth).catch(() => {
      setHealth({
        appName: "ADW",
        version: "unavailable",
        runtime: "browser-preview",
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
  const isBrowserPreview = health?.runtime === "browser-preview";
  const data = isBrowserPreview || !liveData ? demoV2Data : liveData;

  async function openProjectPath(path: string | null) {
    if (!path) {
      return;
    }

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

  return (
    <V2Workbench
      activityDetailError={reviewSessions.detailError?.message}
      activityDetailStatus={reviewSessions.detailStatus}
      activityError={reviewSessions.listError?.message}
      activityStatus={reviewSessions.listStatus}
      data={data}
      gitBranchLogError={workspace.gitBranchLogError}
      gitBranchLogs={workspace.gitBranchLogs}
      gitBranchLogStatus={workspace.gitBranchLogStatus}
      language={language}
      text={v2Copy[language]}
      theme={theme}
      onAnalyzeCleanup={() => void cleanup.refresh(workspace.repositoryPath)}
      onCaptureActivity={() => void captureActivity()}
      onGenerateSummary={() => void summary.refresh(workspace.repositoryPath)}
      onLanguageChange={setLanguage}
      onImportCodexActivity={() => void importCodexActivity()}
      onNewActivity={() => void startActivity()}
      onOpenProject={() => void openProject()}
      onPathChange={workspace.setRepositoryPath}
      onProjectDrop={(paths) => {
        const [path] = paths;
        setProjectDropMessage(null);
        void openProjectPath(path ?? null);
      }}
      onProjectDropMessageDismiss={() => setProjectDropMessage(null)}
      onProjectDropUnsupported={() => setProjectDropMessage(language === "zh" ? "请在桌面应用中拖入项目文件夹，或使用“打开项目”选择目录。" : "Use the desktop app or Open Project to choose a folder. Browser drops do not expose folder paths.")}
      onRefresh={() => {
        void workspace.refreshRepository();
        void tasks.refresh();
        void reviewSessions.refresh();
      }}
      onRefreshRepository={() => void workspace.refreshRepository()}
      onLoadGitBranchLog={(branchName) => void workspace.loadGitBranchLog(branchName)}
      onSwitchGitBranch={(branchName) => switchGitBranch(branchName)}
      onLoadTurn={(sessionId, turnId) => {
        if (!isBrowserPreview) void reviewSessions.loadTurn(sessionId, turnId);
      }}
      onLoadSessionFileDiff={(sessionId, filePath, turnId) => {
        if (!isBrowserPreview) void reviewSessions.loadFileDiff(sessionId, filePath, turnId);
      }}
      onLoadInsight={(scope) => {
        if (!isBrowserPreview) void reviewSessions.loadInsight(scope);
      }}
      onPreloadSessionResources={(request) => {
        if (!isBrowserPreview) reviewSessions.preloadSessionResources(request);
      }}
      onEnsureActivityLoaded={() => {
        if (!isBrowserPreview) void reviewSessions.ensureSelectedSessionLoaded();
      }}
      onLoadActivity={(activityId) => {
        if (!isBrowserPreview) void reviewSessions.load(activityId);
      }}
      onSelectFile={(change) => void workspace.selectFile(change)}
      onSelectActivity={(activityId) => reviewSessions.selectSession(activityId)}
      onSuggestCommit={() => void commit.refresh(workspace.repositoryPath)}
      onThemeChange={setTheme}
      projectDropActive={projectDropActive}
      projectDropMessage={projectDropMessage}
      insightByScopeKey={reviewSessions.insightByScopeKey}
      insightErrorByScopeKey={reviewSessions.insightErrorByScopeKey}
      insightStatusByScopeKey={reviewSessions.insightStatusByScopeKey}
      sessionFileDiffByKey={reviewSessions.fileDiffByKey}
      sessionFileDiffErrorByKey={reviewSessions.fileDiffErrorByKey}
      sessionFileDiffStatusByKey={reviewSessions.fileDiffStatusByKey}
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
