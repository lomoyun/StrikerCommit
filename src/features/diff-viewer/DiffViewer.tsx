import { Code2 } from "lucide-react";
import { Panel, PanelHeader } from "../../components/ui/Panel";
import type { AppCopy } from "../../lib/i18n/copy";
import type { AppError, AsyncStatus, FileDiff } from "../../types/contracts";

interface DiffViewerProps {
  diff: FileDiff | null;
  error: AppError | null;
  status: AsyncStatus;
  text: AppCopy["diff"];
}

export function DiffViewer({ diff, error, status, text }: DiffViewerProps) {
  const lines = diff?.hunks.flatMap((hunk) => [hunk.header, ...hunk.lines]) ?? [];

  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader>
        <div>
          <h2 className="text-sm font-semibold">{text.title}</h2>
          <p className="text-xs text-muted-foreground">{diff?.path ?? text.inlineTextDiff}</p>
        </div>
        <span className="rounded-sm bg-muted px-2 py-1 text-xs text-muted-foreground">{diff?.kind ?? status}</span>
      </PanelHeader>
      <div className="min-h-0 flex-1 overflow-auto bg-[#111418] p-4 font-mono text-xs text-slate-300">
        <div className="mb-3 flex items-center gap-2 text-slate-400">
          <Code2 className="h-4 w-4" />
          {diff?.warning ?? error?.message ?? text.waiting}
        </div>
        {(lines.length > 0 ? lines : [text.empty]).map((line, index) => (
          <div key={line} className="grid grid-cols-[48px_1fr] gap-3 border-l border-slate-700/70 pl-3">
            <span className="select-none text-right text-slate-600">{index + 1}</span>
            <span className={lineColor(line)}>{line}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function lineColor(line: string) {
  if (line.startsWith("+")) {
    return "text-emerald-300";
  }

  if (line.startsWith("-")) {
    return "text-red-300";
  }

  if (line.startsWith("@@")) {
    return "text-sky-300";
  }

  return "";
}
