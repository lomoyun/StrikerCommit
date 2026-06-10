import { Circle, FolderOpen, RefreshCw } from "lucide-react";
import type { AppHealth } from "../../types/contracts";
import { Button } from "../../components/ui/Button";

interface StatusBarProps {
  health: AppHealth | null;
}

export function StatusBar({ health }: StatusBarProps) {
  return (
    <header className="flex h-12 items-center justify-between border-b border-border bg-panel px-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Circle className="h-3.5 w-3.5 fill-current" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold">AI Development Workspace</h1>
          <p className="truncate text-xs text-muted-foreground">
            Task driven Git workspace · {health?.version ?? "starting"}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" title="Open repository">
          <FolderOpen className="h-4 w-4" />
          Open
        </Button>
        <Button variant="ghost" title="Refresh workspace">
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>
    </header>
  );
}
