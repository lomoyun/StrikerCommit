import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "./Button";
import { useVisualCopy } from "../../lib/i18n/visualCopy";

export function Dialog({ title, children, onClose, className = "max-w-3xl" }: { title: string; children: ReactNode; onClose(): void; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose); closeRef.current = onClose;
  const copy = useVisualCopy();
  useEffect(() => {
    const previous = document.activeElement;
    ref.current?.focus();
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, []);
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`workbench-popover flex max-h-[90dvh] w-full flex-col p-0 outline-none ${className}`} onKeyDown={e => {
      if (e.key === "Escape") { e.stopPropagation(); closeRef.current(); }
      if (e.key !== "Tab") return;
      const nodes = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),a[href],[tabindex="0"]') ?? []).filter(node => node.offsetParent !== null);
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (!first) { e.preventDefault(); return; }
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || document.activeElement === ref.current)) { e.preventDefault(); first.focus(); }
    }}>
      <header className="flex shrink-0 items-center justify-between border-b border-border px-5 py-3"><h2 className="text-base font-semibold">{title}</h2><Button aria-label={copy.close} variant="ghost" onClick={onClose}><X className="h-4 w-4" /></Button></header>
      <div className="workspace-scrollbar min-h-0 overflow-auto p-5">{children}</div>
    </div>
  </div>;
}
