import { Boxes, ShieldAlert, Sparkles } from "lucide-react";
import { Panel, PanelHeader } from "../../components/ui/Panel";
import type { AppCopy } from "../../lib/i18n/copy";
import type { RepositoryStatus } from "../../types/contracts";

interface InsightPanelProps {
  repositoryStatus: RepositoryStatus | null;
  text: AppCopy["project"];
}

export function InsightPanel({ repositoryStatus, text }: InsightPanelProps) {
  const insights = [
    { icon: Boxes, label: text.projectMap, value: repositoryStatus?.path ?? text.waitingForScan },
    { icon: Sparkles, label: text.branch, value: repositoryStatus?.branch ?? text.noRepository },
    {
      icon: ShieldAlert,
      label: text.scan,
      value: repositoryStatus ? text.scanValue(repositoryStatus.scanDurationMs, repositoryStatus.changes.length) : text.noAnalysis,
    },
  ];

  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader>
        <div>
          <h2 className="text-sm font-semibold">{text.title}</h2>
          <p className="text-xs text-muted-foreground">{text.subtitle}</p>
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
