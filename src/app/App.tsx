import { useEffect, useMemo, useState } from "react";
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

export function App() {
  const [health, setHealth] = useState<AppHealth | null>(null);
  const [language, setLanguage] = useState<Language>("en");
  const [theme, setTheme] = useState<ThemeMode>("dark");
  const workspace = useRepositoryWorkspace();
  const tasks = useTasks();
  const summary = useSummary();
  const cleanup = useCleanup();
  const commit = useCommitSuggestion();
  const reviewSessions = useReviewSessions(workspace.repositoryPath);

  useEffect(() => {
    void getAppHealth().then(setHealth).catch(() => {
      setHealth({
        appName: "ADW",
        version: "unavailable",
        runtime: "browser-preview",
      });
    });
  }, []);

  const liveData = useMemo(() => buildLiveV2Data({
    cleanup: cleanup.data,
    commit: commit.data,
    repositoryPath: workspace.repositoryPath,
    repositoryStatus: workspace.repositoryStatus,
    reviewSessions: reviewSessions.sessions,
    selectedReviewSession: reviewSessions.selectedSession,
    selectedDiff: workspace.selectedDiff,
    selectedTask: tasks.selectedTask,
    summary: summary.data,
  }), [
    cleanup.data,
    commit.data,
    summary.data,
    tasks.selectedTask,
    workspace.repositoryPath,
    workspace.repositoryStatus,
    workspace.selectedDiff,
    reviewSessions.sessions,
    reviewSessions.selectedSession,
  ]);
  const isBrowserPreview = health?.runtime === "browser-preview";
  const data = isBrowserPreview || !liveData ? demoV2Data : liveData;

  async function openProject() {
    const path = await openProjectDirectory();
    if (!path) {
      return;
    }

    await workspace.refreshRepository(path);
    void tasks.refresh();
    void reviewSessions.refresh(path);
  }

  async function startActivity() {
    const title = workspace.repositoryStatus?.isDirty ? "Manual Review" : "Manual Activity";
    await reviewSessions.startManual(workspace.repositoryPath, title);
    await workspace.refreshRepository();
  }

  async function captureActivity() {
    const sessionId = reviewSessions.selectedSession?.id ?? reviewSessions.sessions[0]?.id;
    if (!sessionId) {
      await startActivity();
      return;
    }

    await reviewSessions.captureCurrent(sessionId);
    await workspace.refreshRepository();
  }

  return (
    <V2Workbench
      data={data}
      language={language}
      text={v2Copy[language]}
      theme={theme}
      onAnalyzeCleanup={() => void cleanup.refresh(workspace.repositoryPath)}
      onCaptureActivity={() => void captureActivity()}
      onGenerateSummary={() => void summary.refresh(workspace.repositoryPath)}
      onLanguageChange={setLanguage}
      onNewActivity={() => void startActivity()}
      onOpenProject={() => void openProject()}
      onPathChange={workspace.setRepositoryPath}
      onRefresh={() => {
        void workspace.refreshRepository();
        void tasks.refresh();
        void reviewSessions.refresh();
      }}
      onSelectFile={(change) => void workspace.selectFile(change)}
      onSelectActivity={(activityId) => void reviewSessions.load(activityId)}
      onSuggestCommit={() => void commit.refresh(workspace.repositoryPath)}
      onThemeChange={setTheme}
    />
  );
}
