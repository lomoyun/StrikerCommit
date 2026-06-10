import { PanelBottom, ShieldAlert } from "lucide-react";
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
    <section className={cn("border-t border-border bg-panel", open ? "h-40" : "h-9")}>
      <button className="flex h-9 w-full items-center gap-2 px-3 text-left text-xs text-muted-foreground" onClick={onToggle} type="button">
        <PanelBottom className="h-3.5 w-3.5" />
        {open ? text.terminal.expanded : text.terminal.collapsed}
      </button>
      {open ? (
        <div className="border-t border-border p-3 font-mono text-xs text-muted-foreground">
          {text.terminal.output} | {data.review.commands.join(" | ")}
        </div>
      ) : null}
    </section>
  );
}

export function FilesDrawer({ data, text, onClose }: { data: V2Data; text: V2Copy; onClose: () => void }) {
  return (
    <div className="fixed inset-y-0 right-0 z-20 w-96 border-l border-border bg-panel shadow-2xl">
      <div className="flex h-12 items-center justify-between border-b border-border px-3">
        <h2 className="text-sm font-semibold">{text.drawer.title}</h2>
        <Button onClick={onClose} size="sm" variant="ghost">
          {text.drawer.close}
        </Button>
      </div>
      <div className="space-y-1 overflow-auto p-3">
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
