import { Boxes, ShieldAlert, Sparkles } from "lucide-react";
import { Panel, PanelHeader } from "../../components/ui/Panel";
import type { RepositoryStatus } from "../../types/contracts";

interface InsightPanelProps {
  repositoryStatus: RepositoryStatus | null;
}

export function InsightPanel({ repositoryStatus }: InsightPanelProps) {
  const insights = [
    { icon: Boxes, label: "Project map", value: repositoryStatus?.path ?? "Waiting for scan" },
    { icon: Sparkles, label: "Branch", value: repositoryStatus?.branch ?? "No repository" },
    {
      icon: ShieldAlert,
      label: "Scan",
      value: repositoryStatus ? `${repositoryStatus.scanDurationMs} ms · ${repositoryStatus.changes.length} changes` : "No analysis yet",
    },
  ];

  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader>
        <div>
          <h2 className="text-sm font-semibold">Project</h2>
          <p className="text-xs text-muted-foreground">Map and AI insight</p>
        </div>
      </PanelHeader>
      <div className="space-y-3 p-3">
        {insights.map((item) => (
          <div key={item.label} className="rounded-md border border-border bg-background p-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <item.icon className="h-4 w-4 text-muted-foreground" />
              {item.label}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">{item.value}</p>
          </div>
        ))}
      </div>
    </Panel>
  );
}
