import { Code2 } from "lucide-react";
import { Panel, PanelHeader } from "../../components/ui/Panel";

const sampleLines = [
  "Select a changed file to preview its diff.",
  "Text diffs will appear here with stable line spacing.",
  "Binary, too-large, or unavailable files will show a clear empty state.",
];

export function DiffViewer() {
  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader>
        <div>
          <h2 className="text-sm font-semibold">Diff Viewer</h2>
          <p className="text-xs text-muted-foreground">Inline text diff</p>
        </div>
        <span className="rounded-sm bg-muted px-2 py-1 text-xs text-muted-foreground">No file selected</span>
      </PanelHeader>
      <div className="min-h-0 flex-1 overflow-auto bg-[#111418] p-4 font-mono text-xs text-slate-300">
        <div className="mb-3 flex items-center gap-2 text-slate-400">
          <Code2 className="h-4 w-4" />
          Waiting for repository data
        </div>
        {sampleLines.map((line, index) => (
          <div key={line} className="grid grid-cols-[48px_1fr] gap-3 border-l border-slate-700/70 pl-3">
            <span className="select-none text-right text-slate-600">{index + 1}</span>
            <span>{line}</span>
          </div>
        ))}
      </div>
    </Panel>
  );
}
