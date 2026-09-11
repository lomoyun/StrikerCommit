import type { ReactNode } from "react";
import { cn } from "../../lib/formatting/cn";

export type StatusTone = "neutral" | "primary" | "success" | "warning" | "danger" | "muted" | "purple" | "amber";

interface StatusBadgeProps {
  children: ReactNode;
  className?: string;
  dot?: boolean;
  tone?: StatusTone;
}

const tones: Record<StatusTone, string> = {
  neutral: "border-border bg-muted text-muted-foreground",
  primary: "border-accent/30 bg-accent-soft text-accent",
  success: "border-success/30 bg-success-soft text-success",
  warning: "border-warning/30 bg-warning-soft text-warning",
  danger: "border-danger/30 bg-danger-soft text-danger",
  muted: "border-border bg-subtle text-tertiary-foreground",
  purple: "border-purple/20 bg-purple-soft text-purple",
  amber: "border-amber/30 bg-amber-soft text-amber",
};

const dotTones: Record<StatusTone, string> = {
  neutral: "bg-muted-foreground",
  primary: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  muted: "bg-tertiary-foreground",
  purple: "bg-purple",
  amber: "bg-amber",
};

export function StatusBadge({ children, className, dot = true, tone = "neutral" }: StatusBadgeProps) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-md border px-2 text-xs font-medium", tones[tone], className)}>
      {dot ? <span className={cn("h-1.5 w-1.5 rounded-full", dotTones[tone])} /> : null}
      {children}
    </span>
  );
}
