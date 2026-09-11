import { useEffect, useState, type ReactNode } from "react";
import { PanelLeft, PanelRight } from "lucide-react";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";
import { ResizableColumns, type ResizableColumnPanel } from "./ResizableColumns";
import { useVisualCopy } from "../../lib/i18n/visualCopy";

function useWidth() {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => { const resize = () => setWidth(window.innerWidth); window.addEventListener("resize", resize); return () => window.removeEventListener("resize", resize); }, []);
  return width;
}
function storedOpen(key: string, fallback: boolean) {
  try { const value = window.localStorage.getItem(key); return value === null ? fallback : value === "true"; } catch { return fallback; }
}
export function WorkbenchPanels({ children, left, right, toolbar, storageKey, rightDefault = false }: {
  children: ReactNode; left?: ReactNode; right?: ReactNode; toolbar?: ReactNode; storageKey: string; rightDefault?: boolean;
}) {
  const copy = useVisualCopy(), width = useWidth();
  const [leftOpen, setLeftOpen] = useState(() => storedOpen(storageKey + ".leftOpen", true));
  const [rightOpen, setRightOpen] = useState(() => storedOpen(storageKey + ".rightOpen", rightDefault));
  const [drawer, setDrawer] = useState<"left" | "right">();
  const showLeft = Boolean(left && leftOpen && width >= 1024), showRight = Boolean(right && rightOpen && width >= 1440);
  useEffect(() => {
    try { window.localStorage.setItem(storageKey + ".leftOpen", String(leftOpen)); window.localStorage.setItem(storageKey + ".rightOpen", String(rightOpen)); } catch { /* UI preferences are optional. */ }
  }, [leftOpen, rightOpen, storageKey]);
  const panels: ResizableColumnPanel[] = [];
  if (showLeft) panels.push({ id: "left", label: copy.navigation, defaultSize: 240, minSize: 200, maxSize: 320, children: left, className: "bg-rail" });
  panels.push({ id: "content", label: copy.workspace, defaultSize: Math.max(400, width - (showLeft ? 250 : 0) - (showRight ? 310 : 0)), minSize: Math.min(400, width), children });
  if (showRight) panels.push({ id: "right", label: copy.details, defaultSize: 300, minSize: 260, maxSize: 400, children: right, className: "bg-panel" });
  return <div className="flex h-full min-h-0 min-w-0 flex-col">
    <div className="flex min-h-10 shrink-0 items-center gap-2 border-b border-border bg-panel px-3 py-1">
      {left && <Button aria-label={showLeft ? copy.hideLeft : copy.showLeft} title={showLeft ? copy.hideLeft : copy.showLeft} aria-expanded={showLeft || drawer === "left"} size="sm" variant="ghost" onClick={() => width < 1024 ? setDrawer("left") : setLeftOpen(v => !v)}><PanelLeft className="h-4 w-4" /></Button>}
      <div className="flex min-w-0 flex-1 items-center gap-2">{toolbar}</div>
      {right && <Button aria-label={showRight ? copy.hideRight : copy.showRight} title={showRight ? copy.hideRight : copy.showRight} aria-expanded={showRight || drawer === "right"} size="sm" variant="ghost" onClick={() => width < 1440 ? setDrawer("right") : setRightOpen(v => !v)}><PanelRight className="h-4 w-4" /><span className="hidden sm:inline">{copy.details}</span></Button>}
    </div>
    <div className="min-h-0 flex-1"><ResizableColumns key={panels.map(p => p.id).join("-")} panels={panels} storageKey={storageKey + "." + panels.map(p => p.id).join("-")} /></div>
    {drawer && <Dialog title={drawer === "left" ? copy.navigation : copy.details} onClose={() => setDrawer(undefined)} className="max-w-md"><div className="h-[70dvh]">{drawer === "left" ? left : right}</div></Dialog>}
  </div>;
}
