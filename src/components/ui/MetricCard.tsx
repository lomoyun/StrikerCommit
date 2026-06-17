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
    <div className="min-w-0 rounded-lg border border-border bg-panel px-3 py-2 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        <span className="truncate">{label}</span>
      </div>
      <div className={cn("mt-1 truncate text-sm font-semibold", toneText[tone])}>{value}</div>
    </div>
  );
}
