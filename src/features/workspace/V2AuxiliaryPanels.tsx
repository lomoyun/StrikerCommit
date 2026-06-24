import { ChevronsUp, Columns2, Maximize2, MoreVertical, PanelBottom, Plus, ShieldAlert } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { V2Data } from "./v2Model";

export function TerminalPanel({
  data,
  open,
  text,
  onToggle,
}: {
  data: V2Data;
  open: boolean;
  text: V2Copy;
  onToggle: () => void;
}) {
  return (
    <section className={cn("min-h-0 border-t border-border bg-panel", open ? "h-32" : "h-9")}>
      <div className="flex h-9 items-center justify-between px-3 text-xs">
        <button className="flex items-center gap-2 text-left font-medium" onClick={onToggle} type="button">
          <PanelBottom className="h-3.5 w-3.5" />
          {open ? text.terminal.expanded : text.terminal.collapsed}
        </button>
        <div className="flex items-center gap-3 text-muted-foreground">
          <span>{text.terminal.local}</span>
          <Plus className="h-3.5 w-3.5" />
          <MoreVertical className="h-3.5 w-3.5" />
          <span>{text.terminal.python}</span>
          <Columns2 className="h-3.5 w-3.5" />
          <Maximize2 className="h-3.5 w-3.5" />
          <ChevronsUp className="h-3.5 w-3.5" />
        </div>
      </div>
      {open ? (
        <div className="workspace-scrollbar h-[calc(100%-2.25rem)] overflow-auto border-t border-border p-3 font-mono text-[11px] leading-4 text-muted-foreground">
          <div>(venv) ADW $ {data.review.commands[0] ?? "git status"}</div>
          <div>===================== test session starts =====================</div>
          <div>collected {Math.max(data.repositoryStatus.changes.length, 1)} items</div>
          <div>tests/unit/test_task_detail.py::test_get_task_detail_success <span className="text-accent">{text.terminal.passed}</span></div>
          <div>tests/unit/test_task_detail.py::test_get_task_detail_not_found <span className="text-accent">{text.terminal.passed}</span></div>
        </div>
      ) : null}
    </section>
  );
}

export function FilesDrawer({ data, text, onClose }: { data: V2Data; text: V2Copy; onClose: () => void }) {
  return (
    <div className="fixed inset-y-0 right-0 z-20 grid w-96 grid-rows-[48px_minmax(0,1fr)] border-l border-border bg-panel shadow-2xl">
      <div className="flex h-12 items-center justify-between border-b border-border px-3">
        <h2 className="text-sm font-semibold">{text.drawer.title}</h2>
        <Button onClick={onClose} size="sm" variant="ghost">
          {text.drawer.close}
        </Button>
      </div>
      <div className="workspace-scrollbar min-h-0 space-y-1 overflow-auto p-3">
        {data.repositoryStatus.changes.map((file) => (
          <div className="rounded-md border border-border bg-background p-2 font-mono text-xs" key={file.path}>
            {file.path}
          </div>
        ))}
        {!data.repositoryStatus.changes.length ? <p className="text-xs text-muted-foreground">{text.drawer.empty}</p> : null}
      </div>
    </div>
  );
}

export function Notice({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <div className="fixed bottom-12 right-4 z-30 flex items-center gap-2 rounded-md border border-border bg-panel px-3 py-2 text-xs shadow-xl">
      <ShieldAlert className="h-4 w-4 text-amber-500" />
      {message}
      <button className="ml-2 text-muted-foreground" onClick={onClose} type="button">x</button>
    </div>
  );
}
