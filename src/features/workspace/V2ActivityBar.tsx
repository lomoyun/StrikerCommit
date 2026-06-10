import { Braces, Files, GitBranch, LayoutList, Settings, SplitSquareHorizontal } from "lucide-react";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";

const activityItems = [
  { id: "activities", icon: LayoutList },
  { id: "diff", icon: SplitSquareHorizontal },
  { id: "files", icon: Files },
  { id: "git", icon: GitBranch },
  { id: "code", icon: Braces },
] as const;

export function ActivityBar({ text, onFilesOpen }: { text: V2Copy; onFilesOpen: () => void }) {
  return (
    <nav className="flex min-w-0 flex-col items-center justify-between border-r border-border bg-panel py-2">
      <div className="flex flex-col gap-1">
        {activityItems.map((item, index) => {
          const Icon = item.icon;
          return (
            <button
              aria-label={text.activityBar[item.id]}
              className={cn(
                "flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground",
                index === 0 && "bg-muted text-foreground",
              )}
              key={item.id}
              onClick={item.id === "files" ? onFilesOpen : undefined}
              title={text.activityBar[item.id]}
              type="button"
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
      </div>
      <button
        aria-label={text.activityBar.settings}
        className="flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
        title={text.activityBar.settings}
        type="button"
      >
        <Settings className="h-4 w-4" />
      </button>
    </nav>
  );
}
