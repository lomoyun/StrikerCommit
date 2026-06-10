import { Boxes, ShieldAlert, Sparkles } from "lucide-react";
import { Panel, PanelHeader } from "../../components/ui/Panel";

const insights = [
  { icon: Boxes, label: "Project map", value: "Waiting for scan" },
  { icon: Sparkles, label: "AI insight", value: "Fallback ready" },
  { icon: ShieldAlert, label: "Risk", value: "No analysis yet" },
];

export function InsightPanel() {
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
