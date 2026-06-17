import type { ReactNode } from "react";
import { Inbox } from "lucide-react";
import { cn } from "../../lib/formatting/cn";

interface EmptyStateProps {
  action?: ReactNode;
  className?: string;
  description?: string;
  title: string;
}

export function EmptyState({ action, className, description, title }: EmptyStateProps) {
  return (
    <div className={cn("flex min-h-28 flex-col items-center justify-center rounded-md border border-dashed border-border bg-subtle px-4 py-5 text-center", className)}>
      <Inbox className="mb-2 h-5 w-5 text-tertiary-foreground" />
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-xs leading-5 text-muted-foreground">{description}</p> : null}
      {action ? <div className="mt-3">{action}</div> : null}
    </div>
  );
}
