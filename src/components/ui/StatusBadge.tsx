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
  primary: "border-accent/30 bg-accent/10 text-accent",
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  danger: "border-danger/30 bg-danger/10 text-danger",
  muted: "border-border bg-subtle text-tertiary-foreground",
  purple: "border-violet-500/30 bg-violet-500/10 text-violet-500",
  amber: "border-amber/30 bg-amber/10 text-amber",
};

const dotTones: Record<StatusTone, string> = {
  neutral: "bg-muted-foreground",
  primary: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  muted: "bg-tertiary-foreground",
  purple: "bg-violet-500",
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
