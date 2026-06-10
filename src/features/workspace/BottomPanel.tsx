import { CheckCircle2, FileTerminal, MessageSquareText, Shield, Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/formatting/cn";

const tabs = [
  { id: "terminal", label: "Terminal", icon: FileTerminal },
  { id: "summary", label: "Summary", icon: MessageSquareText },
  { id: "cleanup", label: "Cleanup", icon: Trash2 },
  { id: "commit", label: "Commit", icon: CheckCircle2 },
  { id: "risk", label: "Risk", icon: Shield },
];

export function BottomPanel() {
  const [activeTab, setActiveTab] = useState("summary");

  return (
    <section className="h-44 border-t border-border bg-panel">
      <div className="flex h-9 items-center border-b border-border px-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors",
              activeTab === tab.id && "bg-muted text-foreground",
            )}
            onClick={() => setActiveTab(tab.id)}
            type="button"
          >
            <tab.icon className="h-3.5 w-3.5" />
            {tab.label}
          </button>
        ))}
      </div>
      <div className="grid h-[139px] grid-cols-[1fr_280px] gap-0">
        <div className="p-3 text-sm">
          <h2 className="font-semibold capitalize">{activeTab}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            This panel is ready for the next MVP task to connect live workspace data.
          </p>
        </div>
        <div className="border-l border-border p-3 text-xs text-muted-foreground">
          No repository selected. Open a workspace to enable analysis.
        </div>
      </div>
    </section>
  );
}
