import { Circle, FolderOpen, RefreshCw } from "lucide-react";
import { Button } from "../../components/ui/Button";
import type { AppCopy } from "../../lib/i18n/copy";
import type { AppHealth, AsyncStatus } from "../../types/contracts";

interface StatusBarProps {
  health: AppHealth | null;
  repositoryPath: string;
  scanStatus: AsyncStatus;
  text: AppCopy["status"];
  onPathChange: (path: string) => void;
  onRefresh: () => void;
}

export function StatusBar({ health, repositoryPath, scanStatus, text, onPathChange, onRefresh }: StatusBarProps) {
  return (
    <header className="flex h-12 items-center justify-between border-b border-border bg-panel px-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-7 w-7 items-center justify-center rounded-md bg-accent text-accent-foreground">
          <Circle className="h-3.5 w-3.5 fill-current" />
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold">{text.title}</h1>
          <p className="truncate text-xs text-muted-foreground">{text.subtitle(health?.version ?? "starting")}</p>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2 pl-6">
        <input
          className="h-8 min-w-0 max-w-[520px] flex-1 rounded-md border border-border bg-background px-2 font-mono text-xs text-foreground outline-none focus:ring-2 focus:ring-accent"
          onChange={(event) => onPathChange(event.target.value)}
          title={text.repositoryPath}
          value={repositoryPath}
        />
        <Button disabled={scanStatus === "loading"} onClick={onRefresh} variant="outline" title={text.openRepository}>
          <FolderOpen className="h-4 w-4" />
          {scanStatus === "loading" ? text.scanning : text.open}
        </Button>
        <Button disabled={scanStatus === "loading"} onClick={onRefresh} variant="ghost" title={text.refreshWorkspace}>
          <RefreshCw className="h-4 w-4" />
          {text.refresh}
        </Button>
      </div>
    </header>
  );
}
