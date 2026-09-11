import type { ReactNode } from "react";
import { cn } from "../../lib/formatting/cn";

interface MetricCardProps {
  icon?: ReactNode;
  label: string;
  tone?: "default" | "success" | "warning" | "danger" | "primary";
  value: ReactNode;
}

const toneText = {
  default: "text-foreground",
  primary: "text-accent",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
};

export function MetricCard({ icon, label, tone = "default", value }: MetricCardProps) {
  return (
    <div className="min-w-0 border-l border-border bg-panel px-4 py-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className={cn("mt-1 truncate text-lg font-semibold tabular-nums", toneText[tone])}>{value}</div>
    </div>
  );
}
