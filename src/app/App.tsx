import { Activity, GitBranch, PanelBottom, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { getAppHealth } from "../lib/tauri/app";
import type { AppHealth } from "../types/contracts";
import { Button } from "../components/ui/Button";
import { BottomPanel } from "../features/workspace/BottomPanel";
import { ChangeExplorer } from "../features/changes/ChangeExplorer";
import { DiffViewer } from "../features/diff-viewer/DiffViewer";
import { InsightPanel } from "../features/workspace/InsightPanel";
import { StatusBar } from "../features/workspace/StatusBar";
import { TimelinePanel } from "../features/timeline/TimelinePanel";
import { useRepositoryWorkspace } from "../features/workspace/useRepositoryWorkspace";

export function App() {
  const [health, setHealth] = useState<AppHealth | null>(null);
  const workspace = useRepositoryWorkspace();

  useEffect(() => {
    void getAppHealth().then(setHealth).catch(() => {
      setHealth({
        appName: "ADW",
        version: "unavailable",
        runtime: "browser-preview",
      });
    });
  }, []);

  return (
    <div className="flex h-screen min-h-[720px] flex-col bg-background text-foreground">
      <StatusBar
        health={health}
        repositoryPath={workspace.repositoryPath}
        scanStatus={workspace.status}
        onPathChange={workspace.setRepositoryPath}
        onRefresh={workspace.refreshRepository}
      />
      <main className="grid min-h-0 flex-1 grid-cols-[280px_minmax(420px,1fr)_320px] border-y border-border">
        <aside className="min-w-0 border-r border-border bg-panel">
          <TimelinePanel repositoryStatus={workspace.repositoryStatus} />
        </aside>
        <section className="grid min-w-0 grid-rows-[260px_minmax(0,1fr)]">
          <ChangeExplorer
            changes={workspace.repositoryStatus?.changes ?? []}
            error={workspace.error}
            onSelectFile={workspace.selectFile}
            scanStatus={workspace.status}
            selectedPath={workspace.selectedFile?.path ?? null}
          />
          <DiffViewer diff={workspace.selectedDiff} error={workspace.diffError} status={workspace.diffStatus} />
        </section>
        <aside className="min-w-0 border-l border-border bg-panel">
          <InsightPanel repositoryStatus={workspace.repositoryStatus} />
        </aside>
      </main>
      <BottomPanel repositoryPath={workspace.repositoryPath} repositoryStatus={workspace.repositoryStatus} />
      <footer className="flex h-8 items-center justify-between border-t border-border bg-panel px-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <GitBranch className="h-3.5 w-3.5" />
            {workspace.repositoryStatus?.branch ?? "No repository selected"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            {workspace.status}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" title="Open workspace">
            <PanelBottom className="h-3.5 w-3.5" />
            Workspace
          </Button>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" />
            AI fallback ready
          </span>
        </div>
      </footer>
    </div>
  );
}
