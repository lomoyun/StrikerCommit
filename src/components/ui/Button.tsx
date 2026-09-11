import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "../../lib/formatting/cn";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  size?: "sm" | "md";
  variant?: "default" | "ghost" | "outline";
}

const variants = {
  default: "bg-accent text-accent-foreground hover:bg-accent/90 active:bg-accent/80",
  ghost: "hover:bg-muted text-muted-foreground hover:text-foreground",
  outline: "border border-border bg-panel text-foreground hover:bg-muted active:bg-selected",
};

const sizes = {
  sm: "h-7 px-2 text-xs",
  md: "h-8 px-3 text-sm",
};

export function Button({ children, className, size = "md", variant = "default", ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50",
        variants[variant],
        sizes[size],
        className,
      )}
      type="button"
      {...props}
    >
      {children}
    </button>
  );
}
