import { AlertTriangle, CheckCircle2, Circle, Clock3, FileCode2, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AppError, AsyncStatus, SessionTurn } from "../../types/contracts";
import type { ReviewFile } from "../../types/reviewSession";
import type { CuratedTurnRef } from "./curatedReviewModel";
import { fileStats, formatEpochTime, turnTone } from "./workspaceSelectors";

type TurnFilter = "all" | "changed" | "failed" | "risk";

export function TurnTimeline({
  curatedMode = false,
  curatedRefByTurnId,
  hiddenTurns = [],
  selectedTurnId,
  text,
  turnErrorById,
  turnStatusById,
  turns,
  undoPlannedTurnIds,
  onMoveCuratedTurn,
  onSelectTurn,
  onToggleCuratedTurn,
}: {
  curatedMode?: boolean;
  curatedRefByTurnId?: Map<string, CuratedTurnRef>;
  hiddenTurns?: SessionTurn[];
  selectedTurnId: string;
  text: V2Copy;
  turnErrorById?: Record<string, AppError | null>;
  turnStatusById?: Record<string, AsyncStatus>;
  turns: SessionTurn[];
  undoPlannedTurnIds?: Set<string>;
  onMoveCuratedTurn?: (turnId: string, direction: -1 | 1) => void;
  onSelectTurn: (turnId: string) => void;
  onToggleCuratedTurn?: (turnId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<TurnFilter>("all");
  const visibleTurns = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    const filtered = turns.filter((turn) => {
      const matchesQuery = !normalized
        || turn.userMessageSummary.toLowerCase().includes(normalized)
        || turn.assistantMessageSummary.toLowerCase().includes(normalized)
        || `turn ${turn.index}`.includes(normalized);
      const matchesFilter = filter === "all"
        || (filter === "changed" && turn.changedFiles.length > 0)
        || (filter === "failed" && turn.status === "failed")
        || (filter === "risk" && Boolean(turn.analysisSnapshot?.riskReasons.length));
      return matchesQuery && matchesFilter;
    });
    return curatedMode ? filtered : filtered.slice().sort((first, second) => second.index - first.index);
  }, [curatedMode, filter, query, turns]);

  return (
    <aside data-testid="turn-timeline" className="grid h-full min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)] overflow-hidden border-r border-border bg-panel">
      <div className="border-b border-border p-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="min-w-0 text-sm font-semibold">{text.workspace.timeline.title}</h2>
          <span className="shrink-0 text-xs text-muted-foreground" title={text.workspace.timeline.interactions.replace("{count}", String(turns.length))}>{turns.length}</span>
        </div>
        <div className="flex h-8 items-center gap-2 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground">
          <Search className="h-3.5 w-3.5" />
          <input className="min-w-0 flex-1 bg-transparent outline-none" onChange={(event) => setQuery(event.target.value)} placeholder={text.workspace.timeline.search} value={query} />
        </div>
      </div>
      <div data-testid="turn-filters" className="flex min-w-0 flex-wrap gap-1 border-b border-border p-2">
        {([
          ["all", text.workspace.timeline.all],
          ["changed", text.workspace.timeline.changedOnly],
          ["failed", text.workspace.timeline.failedOnly],
          ["risk", text.workspace.timeline.riskOnly],
        ] as Array<[TurnFilter, string]>).map(([value, label]) => (
          <button
            className={cn("h-7 rounded-md px-2 text-xs", filter === value ? "bg-selected text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
            key={value}
            onClick={() => setFilter(value)}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>
      <div className="workspace-scrollbar min-h-0 overflow-auto p-3">
        <button
          className={cn(
            "mb-3 flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs",
            selectedTurnId === "all" ? "border-border bg-selected" : "border-border bg-background hover:bg-muted",
          )}
          onClick={() => onSelectTurn("all")}
          type="button"
        >
          <span className="font-semibold">{text.workspace.timeline.all}</span>
          <span className="text-muted-foreground">{text.review.scope.session}</span>
        </button>
        {!visibleTurns.length ? (
          <EmptyState title={text.workspace.timeline.noTurns} />
        ) : (
          <div className="relative space-y-2 pl-3">
            <div className="absolute bottom-4 left-[21px] top-4 w-px bg-border" />
            {visibleTurns.map((turn) => (
              <div key={turn.id}>
                <TurnTimelineItem
                  active={selectedTurnId === turn.id}
                  error={turnErrorById?.[turn.id]?.message}
                  loadStatus={turnStatusById?.[turn.id]}
                  sourceRef={curatedRefByTurnId?.get(turn.id)}
                  text={text}
                  turn={turn}
                  undoPlanned={undoPlannedTurnIds?.has(turn.id) ?? false}
                  onSelect={() => onSelectTurn(turn.id)}
                />
                {curatedMode ? (
                  <CuratedTurnControls
                    text={text}
                    turn={turn}
                    onMove={onMoveCuratedTurn}
                    onToggle={onToggleCuratedTurn}
                  />
                ) : null}
              </div>
            ))}
            {curatedMode && hiddenTurns.length ? (
              <HiddenTurns text={text} turns={hiddenTurns} onToggle={onToggleCuratedTurn} />
            ) : null}
          </div>
        )}
      </div>
    </aside>
  );
}

function TurnTimelineItem({
  active,
  error,
  loadStatus,
  sourceRef,
  text,
  turn,
  undoPlanned,
  onSelect,
}: {
  active: boolean;
  error?: string | null;
  loadStatus?: AsyncStatus;
  sourceRef?: CuratedTurnRef;
  text: V2Copy;
  turn: SessionTurn;
  undoPlanned?: boolean;
  onSelect: () => void;
}) {
  const stats = fileStats(turn.changedFiles);
  const hasRisk = Boolean(turn.analysisSnapshot?.riskReasons.length);
  return (
    <button
      className={cn(
        "relative ml-4 w-[calc(100%-1rem)] rounded-lg border bg-background p-3 text-left transition-colors",
        active ? "border-border bg-selected border-l-2 border-l-accent" : "border-border hover:bg-muted",
        undoPlanned && "border-dashed",
      )}
      onClick={onSelect}
      type="button"
    >
      <span className={cn("absolute -left-[27px] top-4 grid h-4 w-4 place-items-center rounded-full border bg-panel", active ? "border-accent" : "border-border")}>
        {turnIcon(turn.status, hasRisk)}
      </span>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold">Turn {turn.index.toString().padStart(2, "0")}</span>
            {hasRisk ? <AlertTriangle className="h-3.5 w-3.5 text-warning" /> : null}
            {sourceRef ? (
              <span className="rounded border border-warning/30 bg-warning-soft px-1.5 py-0.5 text-[10px] text-warning">from {sourceRef.sourceSessionTitle ?? sourceRef.sourceSessionId}</span>
            ) : null}
          </div>
          <p className="mt-1 line-clamp-2 text-sm font-medium">{turn.userMessageSummary || turn.assistantMessageSummary}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <StatusBadge tone={turnTone(turn.status)}>{turn.status}</StatusBadge>
          {loadStatus === "loading" ? <StatusBadge tone="primary">{text.workspace.timeline.loadingBadge}</StatusBadge> : null}
          {loadStatus === "error" ? <StatusBadge tone="danger">{text.workspace.timeline.errorBadge}</StatusBadge> : null}
          {undoPlanned ? <StatusBadge tone="warning">{text.workspace.timeline.undoPlanned}</StatusBadge> : null}
        </div>
      </div>
      {error ? <p className="mt-2 line-clamp-2 text-xs text-danger">{error}</p> : null}
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1"><FileCode2 className="h-3.5 w-3.5" /> {turn.changedFiles.length} {text.workspace.timeline.files}</span>
        <span className="inline-flex items-center justify-end gap-1"><Clock3 className="h-3.5 w-3.5" /> {formatEpochTime(turn.startedAt)}</span>
        <span className="font-mono"><span className="text-success">+{stats.additions}</span> <span className="text-danger">-{stats.deletions}</span></span>
        <span className="text-right">{turn.commands.length} {text.workspace.timeline.commands}</span>
      </div>
    </button>
  );
}

function CuratedTurnControls({
  text,
  turn,
  onMove,
  onToggle,
}: {
  text: V2Copy;
  turn: SessionTurn;
  onMove?: (turnId: string, direction: -1 | 1) => void;
  onToggle?: (turnId: string) => void;
}) {
  return (
    <div className="ml-4 mt-1 flex items-center gap-1 rounded-md border border-border bg-subtle px-2 py-1 text-[11px] text-muted-foreground">
      <button className="hover:text-foreground" onClick={() => onMove?.(turn.id, -1)} type="button">{text.workspace.timeline.moveUp}</button>
      <span className="text-border">|</span>
      <button className="hover:text-foreground" onClick={() => onMove?.(turn.id, 1)} type="button">{text.workspace.timeline.moveDown}</button>
      <span className="text-border">|</span>
      <button className="hover:text-warning" onClick={() => onToggle?.(turn.id)} type="button">{text.workspace.timeline.hideFromView}</button>
    </div>
  );
}

function HiddenTurns({ text, turns, onToggle }: { text: V2Copy; turns: SessionTurn[]; onToggle?: (turnId: string) => void }) {
  return (
    <div className="ml-4 rounded-lg border border-dashed border-border bg-subtle p-2 text-xs text-muted-foreground">
      <div className="mb-2 font-medium">{text.workspace.timeline.turnsHidden.replace("{count}", String(turns.length))}</div>
      <div className="space-y-1">
        {turns.map((turn) => (
          <button className="block w-full truncate rounded px-2 py-1 text-left hover:bg-muted hover:text-foreground" key={turn.id} onClick={() => onToggle?.(turn.id)} type="button">
            {text.workspace.timeline.restore} Turn {turn.index.toString().padStart(2, "0")} · {turn.userMessageSummary || turn.assistantMessageSummary}
          </button>
        ))}
      </div>
    </div>
  );
}

function turnIcon(status: SessionTurn["status"], hasRisk: boolean) {
  if (hasRisk) return <AlertTriangle className="h-2.5 w-2.5 text-warning" />;
  if (status === "completed" || status === "tested") return <CheckCircle2 className="h-2.5 w-2.5 text-success" />;
  if (status === "edited") return <Circle className="h-2.5 w-2.5 fill-amber text-amber" />;
  if (status === "failed") return <Circle className="h-2.5 w-2.5 fill-danger text-danger" />;
  return <Circle className="h-2.5 w-2.5 text-tertiary-foreground" />;
}

export function filesForScope(files: ReviewFile[], turns: SessionTurn[], selectedTurnId: string) {
  if (selectedTurnId === "all") return files;
  const turn = turns.find((item) => item.id === selectedTurnId);
  if (!turn) return files;
  const paths = new Set(turn.changedFiles.map((file) => file.path));
  return files.filter((file) => paths.has(file.path));
}

export function reasonForTurnFile(turn: SessionTurn, path: string): string | undefined {
  return turn.changedFiles.find((file) => file.path === path)?.reason;
}

export function turnStatusClass(status: string) {
  if (status === "failed") return "text-danger";
  if (status === "tested" || status === "completed") return "text-success";
  if (status === "edited") return "text-amber";
  return "text-muted-foreground";
}
