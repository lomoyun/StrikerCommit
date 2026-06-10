import type { ReactNode } from "react";
import { cn } from "../../lib/formatting/cn";

interface PanelProps {
  children: ReactNode;
  className?: string;
}

export function Panel({ children, className }: PanelProps) {
  return <div className={cn("min-h-0 min-w-0", className)}>{children}</div>;
}

export function PanelHeader({ children, className }: PanelProps) {
  return (
    <div className={cn("flex h-10 items-center justify-between border-b border-border px-3", className)}>
      {children}
    </div>
  );
}
