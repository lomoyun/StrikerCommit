import { CheckSquare, Copy, ExternalLink, FileCode2, Plus, SplitSquareHorizontal } from "lucide-react";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { FileChange } from "../../types/contracts";
import type { ReviewDecision, ReviewFile, ReviewFileGroup } from "../../types/reviewSession";
import type { ReviewDiffMode, V2Data } from "./v2Model";

interface ReviewWorkspaceProps {
  data: V2Data;
  diffMode: ReviewDiffMode;
  text: V2Copy;
  onDecisionChange: (path: string, decision: ReviewDecision) => void;
  onDiffModeChange: (mode: ReviewDiffMode) => void;
  onPreview: (message: string) => void;
  onSelectFile: (change: FileChange) => void;
}

export function ReviewWorkspace(props: ReviewWorkspaceProps) {
  const lines = props.data.selectedDiff?.hunks.flatMap((hunk) => [hunk.header, ...hunk.lines]) ?? [props.text.review.noDiff];
  const reviewFiles = props.data.reviewSession.reviewFiles;
  const stats = reviewFiles.reduce((sum, file) => ({
    additions: sum.additions + file.additions,
    deletions: sum.deletions + file.deletions,
  }), { additions: 0, deletions: 0 });

  return (
    <section className="grid min-w-0 grid-rows-[174px_40px_minmax(0,1fr)] bg-background">
      <ReviewHeader data={props.data} text={props.text} />
      <ReviewToolbar data={props.data} diffMode={props.diffMode} stats={stats} text={props.text} onDiffModeChange={props.onDiffModeChange} />
      <div className="grid min-h-0 grid-cols-[240px_minmax(0,1fr)]">
        <FileGroups files={reviewFiles} text={props.text} onDecisionChange={props.onDecisionChange} onSelectFile={props.onSelectFile} />
        <DiffPane data={props.data} diffMode={props.diffMode} lines={lines} text={props.text} onPreview={props.onPreview} />
      </div>
    </section>
  );
}

function ReviewHeader({ data, text }: { data: V2Data; text: V2Copy }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_352px] border-b border-border">
      <div className="min-w-0 p-5">
        <h1 className="truncate text-lg font-semibold">{data.review.title}</h1>
        <p className="mt-2 text-xs text-muted-foreground">
          {text.review.started}: {data.review.startedAt}
          <span className="mx-3">{text.review.ended}: {data.review.endedAt}</span>
          <span className="mr-3">{text.review.agent}: {data.review.agent}</span>
          {text.review.duration}: {data.review.duration}
        </p>
        <p className="mt-5 max-w-2xl text-sm leading-6 text-muted-foreground">{text.review.description}</p>
        <button className="mt-3 text-xs text-foreground hover:text-accent" type="button">{text.review.showMore}</button>
      </div>
      <div className="border-l border-border p-4 text-xs">
        <h3 className="mb-2 font-medium">{text.review.prompt}</h3>
        <p className="line-clamp-2 leading-5 text-muted-foreground">{data.review.prompt}</p>
        <h3 className="mb-2 mt-4 font-medium">{text.review.commands} ({data.review.commands.length})</h3>
        <div className="rounded-md border border-border bg-panel p-2 font-mono text-[11px] text-muted-foreground">
          {data.review.commands[0] ?? "git status"}
          <div>+{Math.max(data.review.commands.length - 1, 0)} more</div>
        </div>
      </div>
    </div>
  );
}

function ReviewToolbar({
  data,
  diffMode,
  stats,
  text,
  onDiffModeChange,
}: {
  data: V2Data;
  diffMode: ReviewDiffMode;
  stats: { additions: number; deletions: number };
  text: V2Copy;
  onDiffModeChange: (mode: ReviewDiffMode) => void;
}) {
  return (
    <div className="flex items-center justify-between border-b border-border px-4 text-xs">
      <div className="flex items-center gap-5">
        <span>{text.review.files} <span className="rounded-full bg-muted px-1.5">{data.repositoryStatus.changes.length}</span></span>
        <span>{text.review.changes} <span className="text-accent">+{stats.additions}</span> <span className="text-red-400">-{stats.deletions}</span></span>
      </div>
      <div className="inline-flex rounded-md border border-border bg-panel p-0.5">
        <button className={diffButton(diffMode === "unified")} onClick={() => onDiffModeChange("unified")} type="button">{text.review.unified}</button>
        <button className={diffButton(diffMode === "sideBySide")} onClick={() => onDiffModeChange("sideBySide")} type="button">{text.review.sideBySide}</button>
      </div>
    </div>
  );
}

function FileGroups({
  files,
  text,
  onDecisionChange,
  onSelectFile,
}: {
  files: ReviewFile[];
  text: V2Copy;
  onDecisionChange: (path: string, decision: ReviewDecision) => void;
  onSelectFile: (change: FileChange) => void;
}) {
  const groups = groupReviewFiles(files);
  return (
    <aside className="min-h-0 overflow-auto border-r border-border p-4">
      {groups.map((group) => (
        <div className="mb-5" key={group.id}>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-foreground">{text.review.groups[group.id]} ({group.files.length})</h3>
            <Plus className="h-3.5 w-3.5 text-muted-foreground" />
          </div>
          <div className="space-y-1">
            {group.files.map((file) => (
              <div className="rounded px-1.5 py-1 hover:bg-muted" key={file.path}>
                <button className="grid w-full grid-cols-[18px_minmax(0,1fr)_auto_auto] items-center gap-2 text-left text-xs" onClick={() => onSelectFile(file)} type="button">
                  <CheckSquare className="h-3.5 w-3.5 text-accent" />
                  <span className="truncate font-mono">{shortPath(file.path)}</span>
                  <span className="text-accent">+{file.additions}</span>
                  <span className="text-red-400">-{file.deletions}</span>
                </button>
                <select
                  className="mt-1 h-6 w-full rounded border border-border bg-background px-1 text-[11px] text-muted-foreground outline-none"
                  onChange={(event) => onDecisionChange(file.path, event.target.value as ReviewDecision)}
                  value={file.decision}
                >
                  {decisionOptions.map((decision) => <option key={decision} value={decision}>{text.review.decisions[decision]}</option>)}
                </select>
              </div>
            ))}
            {!group.files.length ? <p className="px-1.5 py-1 text-xs text-muted-foreground">{text.drawer.empty}</p> : null}
          </div>
        </div>
      ))}
    </aside>
  );
}

const decisionOptions: ReviewDecision[] = ["pending", "keep", "stage_candidate", "ignore", "delete_candidate", "exclude_from_commit"];

function DiffPane({ data, diffMode, lines, text, onPreview }: { data: V2Data; diffMode: ReviewDiffMode; lines: string[]; text: V2Copy; onPreview: (message: string) => void }) {
  const selectedFile = data.reviewSession.reviewFiles.find((file) => file.path === data.selectedDiff?.path) ?? data.reviewSession.reviewFiles[0];
  return (
    <div className="relative min-h-0 overflow-auto bg-[#10161d] p-3 font-mono text-xs text-slate-300">
      <div className="mb-2 flex h-8 items-center justify-between rounded-md border border-slate-800 bg-[#151c24] px-2">
        <span className="inline-flex min-w-0 items-center gap-2">
          <FileCode2 className="h-3.5 w-3.5 text-muted-foreground" />
          <span className="truncate">{selectedFile?.path ?? text.review.noDiff}</span>
        </span>
        <span><span className="text-accent">+{selectedFile?.additions ?? 0}</span> <span className="text-red-400">-{selectedFile?.deletions ?? 0}</span></span>
      </div>
      <div className="absolute right-6 top-32 flex gap-1 rounded-md border border-slate-700 bg-[#1b2430] p-1 shadow-xl">
        {[Copy, ExternalLink, SplitSquareHorizontal].map((Icon, index) => (
          <button className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-slate-100" key={index} onClick={() => onPreview(text.review.previewOnly)} type="button">
            <Icon className="h-3.5 w-3.5" />
          </button>
        ))}
      </div>
      {diffMode === "sideBySide" ? <SideBySideDiff lines={lines} text={text} /> : <UnifiedDiff lines={lines} />}
    </div>
  );
}

function UnifiedDiff({ lines }: { lines: string[] }) {
  return (
    <>
      {lines.map((line, index) => (
        <div className={cn("grid min-h-6 grid-cols-[44px_1fr] gap-3 border-l border-slate-700/70 pl-3", lineBg(line))} key={`${index}-${line}`}>
          <span className="text-right text-slate-600">{220 + index}</span>
          <span className={lineColor(line)}>{line}</span>
        </div>
      ))}
    </>
  );
}

function SideBySideDiff({ lines, text }: { lines: string[]; text: V2Copy }) {
  return <div className="grid grid-cols-2 gap-3">{[text.review.before, text.review.after].map((title) => <div key={title}><div className="mb-2 text-slate-500">{title}</div><UnifiedDiff lines={lines} /></div>)}</div>;
}

function diffButton(active: boolean) {
  return cn("h-7 rounded px-3", active ? "bg-muted text-foreground" : "text-muted-foreground");
}

function groupReviewFiles(files: ReviewFile[]) {
  const groupOrder: Array<{ id: keyof V2Copy["review"]["groups"]; group: ReviewFileGroup }> = [
    { id: "taskFiles", group: "task" },
    { id: "relatedFiles", group: "related" },
    { id: "debugFiles", group: "debug" },
    { id: "tempFiles", group: "temp" },
  ];
  return groupOrder.map((item) => ({
    id: item.id,
    files: files.filter((file) => file.group === item.group),
  }));
}

function shortPath(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}

function lineBg(line: string) {
  if (line.startsWith("+")) return "bg-emerald-950/40";
  if (line.startsWith("-")) return "bg-red-950/40";
  return "";
}

function lineColor(line: string) {
  if (line.startsWith("+")) return "text-emerald-300";
  if (line.startsWith("-")) return "text-red-300";
  if (line.startsWith("@@")) return "text-sky-300";
  return "";
}
