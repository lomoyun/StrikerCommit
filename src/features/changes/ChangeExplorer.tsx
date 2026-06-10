import { FileCode2, ListFilter } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Panel, PanelHeader } from "../../components/ui/Panel";
import type { AppError, AsyncStatus, FileChange, FileChangeStatus } from "../../types/contracts";

const groups: Array<{ label: string; status: FileChangeStatus }> = [
  { label: "Modified", status: "modified" },
  { label: "Added", status: "added" },
  { label: "Deleted", status: "deleted" },
  { label: "Untracked", status: "untracked" },
];

interface ChangeExplorerProps {
  changes: FileChange[];
  error: AppError | null;
  scanStatus: AsyncStatus;
  selectedPath: string | null;
  onSelectFile: (change: FileChange) => void;
}

export function ChangeExplorer({ changes, error, scanStatus, selectedPath, onSelectFile }: ChangeExplorerProps) {
  return (
    <Panel className="border-b border-border">
      <PanelHeader>
        <div>
          <h2 className="text-sm font-semibold">Changes</h2>
          <p className="text-xs text-muted-foreground">{changes.length} changed files</p>
        </div>
        <Button size="sm" variant="ghost" title="Filter changes">
          <ListFilter className="h-4 w-4" />
        </Button>
      </PanelHeader>
      <div className="grid h-[219px] grid-cols-4 divide-x divide-border">
        {groups.map((group) => {
          const files = changes.filter((change) => change.status === group.status);

          return (
          <div key={group.label} className="flex min-w-0 flex-col p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold uppercase text-muted-foreground">{group.label}</span>
              <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[11px]">{files.length}</span>
            </div>
            <div className="mt-2 min-h-0 flex-1 overflow-auto">
              {files.length > 0 ? (
                <div className="space-y-1">
                  {files.map((file) => (
                    <button
                      className={`w-full rounded-md px-2 py-1.5 text-left font-mono text-xs hover:bg-muted ${
                        selectedPath === file.path ? "bg-muted text-foreground" : "text-muted-foreground"
                      }`}
                      key={file.path}
                      onClick={() => onSelectFile(file)}
                      title={file.path}
                      type="button"
                    >
                      <span className="block truncate">{file.path}</span>
                      <span className="text-[11px]">+{file.additions} -{file.deletions}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex h-full items-center justify-center text-center text-xs text-muted-foreground">
                  <span className="inline-flex flex-col items-center gap-2">
                    <FileCode2 className="h-5 w-5" />
                    {emptyText(scanStatus, error)}
                  </span>
                </div>
              )}
            </div>
          </div>
        );
        })}
      </div>
    </Panel>
  );
}

function emptyText(status: AsyncStatus, error: AppError | null) {
  if (status === "loading") {
    return "Scanning";
  }

  if (error) {
    return error.message;
  }

  return "No files";
}
