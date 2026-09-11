import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { cn } from "../../lib/formatting/cn";

export interface ResizableColumnPanel {
  children: ReactNode;
  className?: string;
  defaultSize: number;
  id: string;
  label: string;
  maxSize?: number;
  minSize: number;
}

interface ResizableColumnsProps {
  className?: string;
  panels: ResizableColumnPanel[];
  storageKey: string;
}

const handleWidth = 6;

export function ResizableColumns({ className, panels, storageKey }: ResizableColumnsProps) {
  const containerRef = useRef(null);
  const [widths, setWidths] = useState(() => readWidths(storageKey, panels));
  const dragRef = useRef<{ index: number; startX: number; startWidths: number[] } | null>(null);

  const fitToContainer = useCallback((next: number[]) => {
    const container = containerRef.current as { clientWidth: number } | null;
    const containerWidth = container?.clientWidth ?? 0;
    if (!containerWidth) return next;
    return fitWidths(next, panels, containerWidth - handleWidth * (panels.length - 1));
  }, [panels]);

  useEffect(() => {
    setWidths((current) => fitToContainer(current));
  }, [fitToContainer]);

  useEffect(() => {
    try { window.localStorage.setItem(storageKey, JSON.stringify(widths)); } catch { /* Keep resizing usable without preference storage. */ }
  }, [storageKey, widths]);

  useEffect(() => {
    function handleResize() {
      setWidths((current) => fitToContainer(current));
    }
    const observer = new window.ResizeObserver(handleResize);
    if (containerRef.current) observer.observe(containerRef.current);
    window.addEventListener("resize", handleResize);
    return () => { observer.disconnect(); window.removeEventListener("resize", handleResize); };
  }, [fitToContainer]);

  function startDrag(index: number, event: PointerEvent<HTMLButtonElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { index, startX: event.clientX, startWidths: widths };
  }

  function drag(event: PointerEvent<HTMLButtonElement>) {
    const dragState = dragRef.current;
    if (!dragState) return;
    const delta = event.clientX - dragState.startX;
    setWidths(resizePair(dragState.startWidths, panels, dragState.index, delta));
  }

  function stopDrag(event: PointerEvent<HTMLButtonElement>) {
    event.currentTarget.releasePointerCapture(event.pointerId);
    dragRef.current = null;
  }

  const template = useMemo(() => widths.map((width) => `${width}px`).join(" auto "), [widths]);

  return (
    <div className={cn("grid h-full min-h-0 overflow-hidden", className)} ref={containerRef} style={{ gridTemplateColumns: template }}>
      {panels.map((panel, index) => (
        <FragmentWithHandle
          index={index}
          key={panel.id}
          panel={panel}
          showHandle={index < panels.length - 1}
          onDrag={drag}
          onStartDrag={startDrag}
          onStopDrag={stopDrag}
          onKeyboardResize={(delta) => setWidths(current => resizePair(current, panels, index, delta))}
          value={widths[index]}
        />
      ))}
    </div>
  );
}

function FragmentWithHandle({
  index,
  panel,
  showHandle,
  onDrag,
  onStartDrag,
  onStopDrag,
  onKeyboardResize,
  value,
}: {
  index: number;
  panel: ResizableColumnPanel;
  showHandle: boolean;
  onDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  onStartDrag: (index: number, event: PointerEvent<HTMLButtonElement>) => void;
  onStopDrag: (event: PointerEvent<HTMLButtonElement>) => void;
  onKeyboardResize: (delta: number) => void;
  value: number;
}) {
  return (
    <>
      <div className={cn("min-h-0 min-w-0 overflow-hidden", panel.className)}>{panel.children}</div>
      {showHandle ? (
        <button
          aria-label={`Resize ${panel.label}`}
          className="group grid h-full w-1.5 cursor-col-resize touch-none place-items-center border-x border-transparent bg-background hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          onPointerDown={(event) => onStartDrag(index, event)}
          onPointerMove={onDrag}
          onPointerUp={onStopDrag}
          onPointerCancel={onStopDrag}
          onKeyDown={event => { if (event.key === "ArrowLeft" || event.key === "ArrowRight") { event.preventDefault(); onKeyboardResize(event.key === "ArrowLeft" ? -16 : 16); } }}
          aria-orientation="vertical"
          aria-valuemin={panel.minSize}
          aria-valuemax={panel.maxSize}
          aria-valuenow={Math.round(value)}
          role="separator"
          title={`Resize ${panel.label}`}
          type="button"
        >
          <span className="h-10 w-px rounded-full bg-border group-hover:bg-accent" />
        </button>
      ) : null}
    </>
  );
}

function readWidths(key: string, panels: ResizableColumnPanel[]) {
  try {
    const value = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (Array.isArray(value) && value.length === panels.length && value.every((item) => typeof item === "number" && Number.isFinite(item) && item > 0)) {
      return value;
    }
  } catch {
    // Ignore invalid local UI preference values.
  }
  return panels.map((panel) => panel.defaultSize);
}

function resizePair(widths: number[], panels: ResizableColumnPanel[], index: number, delta: number) {
  const next = [...widths];
  const left = panels[index];
  const right = panels[index + 1];
  const leftRoom = delta > 0 ? maxRoom(widths[index], left) : shrinkRoom(widths[index], left);
  const rightRoom = delta > 0 ? shrinkRoom(widths[index + 1], right) : maxRoom(widths[index + 1], right);
  const applied = Math.sign(delta) * Math.min(Math.abs(delta), leftRoom, rightRoom);
  next[index] = widths[index] + applied;
  next[index + 1] = widths[index + 1] - applied;
  return next;
}

function fitWidths(widths: number[], panels: ResizableColumnPanel[], available: number) {
  const minTotal = sum(panels.map((panel) => panel.minSize));
  if (available > 0 && available < minTotal) {
    return panels.map((panel) => Math.max(Math.floor((panel.minSize / minTotal) * available), 80));
  }

  let next = widths.map((width, index) => clamp(width, panels[index].minSize, panels[index].maxSize));
  let diff = available - sum(next);
  for (let pass = 0; Math.abs(diff) > 0.5 && pass < panels.length * 2; pass += 1) {
    const index = findAdjustable(next, panels, diff);
    if (index < 0) break;
    const room = diff > 0 ? maxRoom(next[index], panels[index]) : shrinkRoom(next[index], panels[index]);
    const change = Math.sign(diff) * Math.min(Math.abs(diff), room);
    next[index] += change;
    diff -= change;
  }
  return next.map((width) => Math.round(width));
}

function findAdjustable(widths: number[], panels: ResizableColumnPanel[], diff: number) {
  const flexible = panels.findIndex((panel, index) => !panel.maxSize && (diff > 0 || shrinkRoom(widths[index], panel) > 0));
  if (flexible >= 0) return flexible;
  return widths.findIndex((width, index) => (diff > 0 ? maxRoom(width, panels[index]) > 0 : shrinkRoom(width, panels[index]) > 0));
}

function maxRoom(width: number, panel: ResizableColumnPanel) {
  return panel.maxSize ? Math.max(panel.maxSize - width, 0) : Number.POSITIVE_INFINITY;
}

function shrinkRoom(width: number, panel: ResizableColumnPanel) {
  return Math.max(width - panel.minSize, 0);
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function clamp(value: number, min: number, max?: number) {
  return Math.min(Math.max(value, min), max ?? Number.POSITIVE_INFINITY);
}
