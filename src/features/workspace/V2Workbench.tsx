import { useState } from "react";
import type { Language } from "../../lib/i18n/copy";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { FileChange } from "../../types/contracts";
import { FilesDrawer, Notice, TerminalPanel } from "./V2AuxiliaryPanels";
import { InsightRail } from "./V2InsightRail";
import { ReviewWorkspace } from "./V2ReviewWorkspace";
import { TopBar } from "./V2TopBar";
import type { ReviewDiffMode, ThemeMode, V2Data } from "./v2Model";

export interface V2WorkbenchProps {
  data: V2Data;
  language: Language;
  theme: ThemeMode;
  text: V2Copy;
  onLanguageChange: (language: Language) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onPathChange: (path: string) => void;
  onRefresh: () => void;
  onSelectFile: (change: FileChange) => void;
  onGenerateSummary: () => void;
  onAnalyzeCleanup: () => void;
  onSuggestCommit: () => void;
}

export function V2Workbench(props: V2WorkbenchProps) {
  const [diffMode, setDiffMode] = useState<ReviewDiffMode>("unified");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <div className="flex h-screen min-h-[720px] flex-col bg-background text-foreground" data-theme={props.theme}>
      <TopBar {...props} onDrawerOpen={() => setDrawerOpen(true)} />
      <main className="grid min-h-0 flex-1 grid-cols-[300px_minmax(520px,1fr)_360px] border-y border-border">
        <ActivitiesPanel data={props.data} text={props.text} />
        <ReviewWorkspace
          data={props.data}
          diffMode={diffMode}
          text={props.text}
          onDiffModeChange={setDiffMode}
          onPreview={setNotice}
          onSelectFile={props.onSelectFile}
        />
        <InsightRail
          data={props.data}
          text={props.text}
          onAnalyzeCleanup={props.onAnalyzeCleanup}
          onGenerateSummary={props.onGenerateSummary}
          onPreview={setNotice}
          onSuggestCommit={props.onSuggestCommit}
        />
      </main>
      <TerminalPanel data={props.data} open={terminalOpen} text={props.text} onToggle={() => setTerminalOpen(!terminalOpen)} />
      {notice ? <Notice message={notice} onClose={() => setNotice(null)} /> : null}
      {drawerOpen ? <FilesDrawer data={props.data} text={props.text} onClose={() => setDrawerOpen(false)} /> : null}
    </div>
  );
}

function ActivitiesPanel({ data, text }: { data: V2Data; text: V2Copy }) {
  return (
    <aside className="min-w-0 border-r border-border bg-panel">
      <div className="border-b border-border px-3 py-2">
        <h2 className="text-sm font-semibold">{text.activities.title}</h2>
        <p className="text-xs text-muted-foreground">{text.activities.today}</p>
      </div>
      <div className="space-y-2 p-3">
        {data.activities.map((activity) => (
          <button className="w-full rounded-md border border-border bg-background p-3 text-left hover:bg-muted" key={activity.id} type="button">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium">{activity.title}</span>
              <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{activity.status}</span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
              <span>{activity.time}</span>
              <span>
                {activity.fileCount} {text.top.files} +{activity.additions} -{activity.deletions}
              </span>
            </div>
          </button>
        ))}
        {!data.activities.length ? <p className="text-xs text-muted-foreground">{text.activities.empty}</p> : null}
      </div>
    </aside>
  );
}
