import { cn } from "../../lib/formatting/cn";

interface LoadingSkeletonProps {
  className?: string;
  rows?: number;
}

export function LoadingSkeleton({ className, rows = 3 }: LoadingSkeletonProps) {
  return (
    <div className={cn("space-y-2", className)}>
      {Array.from({ length: rows }).map((_, index) => (
        <div className="h-4 animate-pulse rounded bg-muted" key={index} style={{ width: `${100 - index * 12}%` }} />
      ))}
    </div>
  );
}
