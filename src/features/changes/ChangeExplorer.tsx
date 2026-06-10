import { FileCode2, ListFilter } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Panel, PanelHeader } from "../../components/ui/Panel";

const groups = [
  { label: "Modified", count: 0 },
  { label: "Added", count: 0 },
  { label: "Deleted", count: 0 },
  { label: "Untracked", count: 0 },
];

export function ChangeExplorer() {
  return (
    <Panel className="border-b border-border">
      <PanelHeader>
        <div>
          <h2 className="text-sm font-semibold">Changes</h2>
          <p className="text-xs text-muted-foreground">Open a repository to inspect files</p>
        </div>
        <Button size="sm" variant="ghost" title="Filter changes">
          <ListFilter className="h-4 w-4" />
        </Button>
      </PanelHeader>
      <div className="grid h-[219px] grid-cols-4 divide-x divide-border">
        {groups.map((group) => (
          <div key={group.label} className="flex min-w-0 flex-col p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold uppercase text-muted-foreground">{group.label}</span>
              <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[11px]">{group.count}</span>
            </div>
            <div className="flex flex-1 items-center justify-center text-center text-xs text-muted-foreground">
              <span className="inline-flex flex-col items-center gap-2">
                <FileCode2 className="h-5 w-5" />
                No files
              </span>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}
