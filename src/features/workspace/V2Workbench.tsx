import { useMemo, useState } from "react";
import type { Language } from "../../lib/i18n/copy";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { FileChange } from "../../types/contracts";
import type { ReviewDecision } from "../../types/reviewSession";
import { ActivityBar } from "./V2ActivityBar";
import { FilesDrawer, Notice, TerminalPanel } from "./V2AuxiliaryPanels";
import { CommitRail } from "./V2CommitRail";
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
  onCaptureActivity: () => void;
  onNewActivity: () => void;
  onOpenProject: () => void;
  onSelectActivity: (activityId: string) => void;
  onThemeChange: (theme: ThemeMode) => void;
  onPathChange: (path: string) => void;
  onRefresh: () => void;
  onSelectFile: (change: FileChange) => void;
  onReviewDecisionChange?: (path: string, decision: ReviewDecision) => void;
  onGenerateSummary: () => void;
  onAnalyzeCleanup: () => void;
  onSuggestCommit: () => void;
}

export function V2Workbench(props: V2WorkbenchProps) {
  const [diffMode, setDiffMode] = useState<ReviewDiffMode>("unified");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<Record<string, ReviewDecision>>({});
  const data = useMemo(() => applyDecisions(props.data, decisions), [decisions, props.data]);

  function changeDecision(path: string, decision: ReviewDecision) {
    setDecisions((current) => ({ ...current, [path]: decision }));
    if (decision === "stage_candidate") setNotice(props.text.danger.stage);
    if (decision === "delete_candidate") setNotice(props.text.danger.delete);
    props.onReviewDecisionChange?.(path, decision);
  }

  return (
    <div className="flex h-screen min-h-[720px] flex-col bg-background text-foreground" data-theme={props.theme}>
      <TopBar {...props} data={data} onDrawerOpen={() => setDrawerOpen(true)} />
      <main className="grid min-h-0 flex-1 grid-cols-[48px_224px_minmax(620px,1fr)_260px_260px] border-y border-border">
        <ActivityBar text={props.text} onFilesOpen={() => setDrawerOpen(true)} />
        <ActivitiesPanel
          data={data}
          text={props.text}
          onCaptureActivity={props.onCaptureActivity}
          onNewActivity={props.onNewActivity}
          onSelectActivity={props.onSelectActivity}
        />
        <ReviewWorkspace
          data={data}
          diffMode={diffMode}
          text={props.text}
          onDecisionChange={changeDecision}
          onDiffModeChange={setDiffMode}
          onPreview={setNotice}
          onSelectFile={props.onSelectFile}
        />
        <InsightRail
          data={data}
          text={props.text}
          onAnalyzeCleanup={props.onAnalyzeCleanup}
          onGenerateSummary={props.onGenerateSummary}
          onPreview={setNotice}
          onSuggestCommit={props.onSuggestCommit}
        />
        <CommitRail data={data} text={props.text} onPreview={setNotice} onSuggestCommit={props.onSuggestCommit} />
      </main>
      <TerminalPanel data={data} open={terminalOpen} text={props.text} onToggle={() => setTerminalOpen(!terminalOpen)} />
      {notice ? <Notice message={notice} onClose={() => setNotice(null)} /> : null}
      {drawerOpen ? <FilesDrawer data={data} text={props.text} onClose={() => setDrawerOpen(false)} /> : null}
    </div>
  );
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

function ActivitiesPanel({
  data,
  text,
  onCaptureActivity,
  onNewActivity,
  onSelectActivity,
}: {
  data: V2Data;
  text: V2Copy;
  onCaptureActivity: () => void;
  onNewActivity: () => void;
  onSelectActivity: (activityId: string) => void;
}) {
  return (
    <aside className="min-w-0 border-r border-border bg-panel">
      <div className="flex h-12 items-center justify-between gap-2 border-b border-border px-3">
        <h2 className="text-sm font-semibold">{text.activities.title}</h2>
        <button className="rounded-md bg-muted px-2 py-1 text-xs text-foreground hover:bg-accent hover:text-accent-foreground" onClick={onNewActivity} type="button">
          Start Activity
        </button>
      </div>
      <div className="space-y-2 p-3">
        {data.activitySession ? (
          <div className="rounded-md border border-border bg-background p-3 text-xs text-muted-foreground">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="min-w-0 truncate font-medium text-foreground">{data.activitySession.title}</span>
              <button className="rounded bg-accent px-2 py-1 text-[11px] font-medium text-accent-foreground" onClick={onCaptureActivity} type="button">
                Capture Snapshot
              </button>
            </div>
            <div className="grid grid-cols-[52px_minmax(0,1fr)] gap-y-1">
              <span>branch</span><span className="truncate font-mono text-foreground">{data.activitySession.branch}</span>
              <span>base</span><span className="truncate font-mono text-foreground">{data.activitySession.baseCommit}</span>
              <span>head</span><span className="truncate font-mono text-foreground">{data.activitySession.currentHead}</span>
              <span>files</span><span className="text-foreground">{data.activitySession.reviewFileCount}</span>
              <span>captured</span><span className="truncate text-foreground">{data.activitySession.capturedAt}</span>
            </div>
          </div>
        ) : null}
        <p className="text-xs text-muted-foreground">{text.activities.today}</p>
        {data.activities.map((activity, index) => (
          <button
            className={
              activity.id === data.selectedActivityId || (!data.selectedActivityId && index === 0)
                ? "w-full rounded-md border border-accent bg-background p-3 text-left shadow-[0_0_0_1px_rgba(16,185,129,0.25)]"
                : "w-full rounded-md border border-border bg-background p-3 text-left hover:bg-muted"
            }
            key={activity.id}
            onClick={() => onSelectActivity(activity.id)}
            type="button"
          >
            <div className="mb-2 text-xs text-muted-foreground">{activity.time}</div>
            <div className="flex items-center justify-between gap-2">
              <span className="line-clamp-2 text-sm font-medium">{activity.title}</span>
            </div>
            <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
              <span>{activity.fileCount} {text.top.files}</span>
              <span>
                <span className="text-accent">+{activity.additions}</span> <span className="text-red-400">-{activity.deletions}</span>
              </span>
            </div>
            <span className="mt-3 inline-flex rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-medium text-accent">{activity.status}</span>
          </button>
        ))}
        {!data.activities.length ? <p className="text-xs text-muted-foreground">{text.activities.empty}</p> : null}
      </div>
    </aside>
  );
}
