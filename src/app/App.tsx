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

export function App() {
  const [health, setHealth] = useState<AppHealth | null>(null);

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
      <StatusBar health={health} />
      <main className="grid min-h-0 flex-1 grid-cols-[280px_minmax(420px,1fr)_320px] border-y border-border">
        <aside className="min-w-0 border-r border-border bg-panel">
          <TimelinePanel />
        </aside>
        <section className="grid min-w-0 grid-rows-[260px_minmax(0,1fr)]">
          <ChangeExplorer />
          <DiffViewer />
        </section>
        <aside className="min-w-0 border-l border-border bg-panel">
          <InsightPanel />
        </aside>
      </main>
      <BottomPanel />
      <footer className="flex h-8 items-center justify-between border-t border-border bg-panel px-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <GitBranch className="h-3.5 w-3.5" />
            No repository selected
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Activity className="h-3.5 w-3.5" />
            Idle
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
