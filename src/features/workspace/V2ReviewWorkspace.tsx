import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { FileChange } from "../../types/contracts";
import { cn } from "../../lib/formatting/cn";
import type { ReviewDiffMode, V2Data } from "./v2Model";

interface ReviewWorkspaceProps {
  data: V2Data;
  diffMode: ReviewDiffMode;
  text: V2Copy;
  onDiffModeChange: (mode: ReviewDiffMode) => void;
  onPreview: (message: string) => void;
  onSelectFile: (change: FileChange) => void;
}

export function ReviewWorkspace({
  data,
  diffMode,
  text,
  onDiffModeChange,
  onPreview,
  onSelectFile,
}: ReviewWorkspaceProps) {
  const lines = data.selectedDiff?.hunks.flatMap((hunk) => [hunk.header, ...hunk.lines]) ?? [text.review.noDiff];

  return (
    <section className="grid min-w-0 grid-rows-[172px_220px_minmax(0,1fr)] bg-background">
      <ReviewHeader data={data} diffMode={diffMode} text={text} onDiffModeChange={onDiffModeChange} />
      <FileGroups data={data} text={text} onSelectFile={onSelectFile} />
      <DiffPane diffMode={diffMode} lines={lines} text={text} onPreview={onPreview} />
    </section>
  );
}

function ReviewHeader({
  data,
  diffMode,
  text,
  onDiffModeChange,
}: Pick<ReviewWorkspaceProps, "data" | "diffMode" | "text" | "onDiffModeChange">) {
  return (
    <div className="border-b border-border p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-base font-semibold">{data.review.title}</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {text.review.started}: {data.review.startedAt} | {text.review.ended}: {data.review.endedAt} | {text.review.agent}: {data.review.agent} |{" "}
            {text.review.duration}: {data.review.duration}
          </p>
        </div>
        <div className="inline-flex rounded-md border border-border bg-panel p-0.5 text-xs">
          <button className={diffButton(diffMode === "unified")} onClick={() => onDiffModeChange("unified")} type="button">
            {text.review.unified}
          </button>
          <button className={diffButton(diffMode === "sideBySide")} onClick={() => onDiffModeChange("sideBySide")} type="button">
            {text.review.sideBySide}
          </button>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-[1fr_220px] gap-3 text-xs">
        <div className="rounded-md border border-border bg-panel p-2">
          <span className="font-medium">{text.review.prompt}: </span>
          <span className="text-muted-foreground">{data.review.prompt}</span>
        </div>
        <div className="rounded-md border border-border bg-panel p-2">
          <span className="font-medium">{text.review.commands}: </span>
          <span className="text-muted-foreground">{data.review.commands.join(", ")}</span>
        </div>
      </div>
    </div>
  );
}

function FileGroups({ data, text, onSelectFile }: Pick<ReviewWorkspaceProps, "data" | "text" | "onSelectFile">) {
  return (
    <div className="grid grid-cols-4 divide-x divide-border border-b border-border">
      {data.fileGroups.map((group) => (
        <div className="min-w-0 p-3" key={group.id}>
          <h3 className="mb-2 text-xs font-semibold uppercase text-muted-foreground">{text.review.groups[group.id]}</h3>
          <div className="space-y-1">
            {group.files.map((file) => (
              <button className="w-full rounded px-2 py-1 text-left font-mono text-xs hover:bg-muted" key={file.path} onClick={() => onSelectFile(file)} type="button">
                <span className="block truncate">{file.path}</span>
              </button>
            ))}
            {!group.files.length ? <p className="px-2 py-1 text-xs text-muted-foreground">{text.drawer.empty}</p> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function DiffPane({ diffMode, lines, text, onPreview }: { diffMode: ReviewDiffMode; lines: string[]; text: V2Copy; onPreview: (message: string) => void }) {
  return (
    <div className="min-h-0 overflow-auto bg-[#111418] p-3 font-mono text-xs text-slate-300">
      <div className="mb-2 flex gap-2">
        {[text.review.copy, text.review.open, text.review.stage, text.review.reveal].map((action) => (
          <button className="rounded border border-slate-700 px-2 py-1 text-slate-300" key={action} onClick={() => onPreview(action === text.review.stage ? text.danger.stage : text.review.previewOnly)} type="button">
            {action}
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
        <div className="grid grid-cols-[42px_1fr] gap-3 border-l border-slate-700/70 pl-3" key={`${index}-${line}`}>
          <span className="text-right text-slate-600">{index + 1}</span>
          <span className={lineColor(line)}>{line}</span>
        </div>
      ))}
    </>
  );
}

function SideBySideDiff({ lines, text }: { lines: string[]; text: V2Copy }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {[text.review.before, text.review.after].map((title) => (
        <div key={title}>
          <div className="mb-2 text-slate-500">{title}</div>
          <UnifiedDiff lines={lines} />
        </div>
      ))}
    </div>
  );
}

function diffButton(active: boolean) {
  return cn("h-7 rounded px-2", active ? "bg-muted text-foreground" : "text-muted-foreground");
}

function lineColor(line: string) {
  if (line.startsWith("+")) return "text-emerald-300";
  if (line.startsWith("-")) return "text-red-300";
  if (line.startsWith("@@")) return "text-sky-300";
  return "";
}
