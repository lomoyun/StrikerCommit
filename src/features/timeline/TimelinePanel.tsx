import { Archive, GitCommit, Plus } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Panel, PanelHeader } from "../../components/ui/Panel";

const taskRows = [
  { title: "Current task", meta: "No active ADW task yet", status: "Idle" },
  { title: "Recent snapshot", meta: "Open a repository to begin", status: "Empty" },
];

export function TimelinePanel() {
  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader>
        <div>
          <h2 className="text-sm font-semibold">Timeline</h2>
          <p className="text-xs text-muted-foreground">Tasks and snapshots</p>
        </div>
        <Button size="sm" variant="ghost" title="Create task">
          <Plus className="h-4 w-4" />
        </Button>
      </PanelHeader>
      <div className="space-y-2 p-3">
        {taskRows.map((task) => (
          <div key={task.title} className="rounded-md border border-border bg-background p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-sm font-medium">{task.title}</span>
              <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                {task.status}
              </span>
            </div>
            <p className="mt-1 truncate text-xs text-muted-foreground">{task.meta}</p>
          </div>
        ))}
      </div>
      <div className="mt-auto border-t border-border p-3">
        <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <GitCommit className="h-3.5 w-3.5" />
            0 commits
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Archive className="h-3.5 w-3.5" />
            0 archived
          </span>
        </div>
      </div>
    </Panel>
  );
}
