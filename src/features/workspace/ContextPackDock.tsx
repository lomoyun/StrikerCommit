import { ArrowDown, ArrowUp, Copy, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { ContextItemFeedback, ContextPack } from "./contextPackModel";
import { contextPackSummary, seedPromptFromContextPack, serializeContextPackAsAgentsSnippet, serializeContextPackAsContext } from "./contextPackModel";

interface ContextPackDockProps {
  pack: ContextPack;
  text: V2Copy;
  onAddNote: (note: string) => void;
  onMoveItem: (itemId: string, direction: -1 | 1) => void;
  onRecordFeedback: (itemId: string, feedback: ContextItemFeedback) => void;
  onRemoveItem: (itemId: string) => void;
}

export function ContextPackDock({ pack, text, onAddNote, onMoveItem, onRecordFeedback, onRemoveItem }: ContextPackDockProps) {
  const [note, setNote] = useState("");
  const summary = contextPackSummary(pack);

  function submitNote() {
    const value = note.trim();
    if (!value) return;
    onAddNote(value);
    setNote("");
  }

  return (
    <section className="border-b border-border bg-panel px-4 py-2">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Sparkles className="h-4 w-4 text-accent" />
        <h2 className="text-sm font-semibold">{text.contextPack.title}</h2>
        <span className="text-xs font-mono text-muted-foreground">
          {summary.itemCount} {text.contextPack.summaryItems} · {summary.sessionCount} {text.contextPack.summarySessions} · {summary.revertedCount} {text.contextPack.summaryReverted} · {summary.staleCount} {text.contextPack.summaryStale}
        </span>
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <CopyButton label={text.contextPack.copyContext} value={serializeContextPackAsContext(pack)} />
          <CopyButton label={text.contextPack.agentsMd} value={serializeContextPackAsAgentsSnippet(pack)} />
          <CopyButton label={text.contextPack.seed} value={seedPromptFromContextPack(pack)} />
        </div>
      </div>
      <div className="mt-2 grid gap-3 lg:grid-cols-[minmax(0,1fr)_220px]">
        <div className="workspace-scrollbar flex min-w-0 gap-2 overflow-x-auto pb-1">
          {pack.items.length ? pack.items.map((item, index) => (
            <article className="w-64 shrink-0 rounded-md border border-border bg-background p-2" key={item.id}>
              <div className="mb-1 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold">{item.title}</p>
                  <p className="truncate text-[11px] text-muted-foreground">{item.source.label}</p>
                </div>
                <button className="text-muted-foreground hover:text-danger" onClick={() => onRemoveItem(item.id)} title={text.contextPack.remove} type="button">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="line-clamp-2 min-h-[32px] text-xs text-muted-foreground">{item.body}</p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <StatusBadge className="h-5 px-1.5" dot={false} tone={qualityTone(item.quality)}>{item.quality}</StatusBadge>
                  <StatusBadge className="h-5 px-1.5" dot={false} tone={item.staleness === "stale" ? "warning" : "muted"}>{item.staleness}</StatusBadge>
                  {item.feedback ? <StatusBadge className="h-5 px-1.5" dot={false} tone={feedbackTone(item.feedback)}>{item.feedback}</StatusBadge> : null}
                </div>
                <div className="flex items-center gap-1">
                  <button className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" disabled={index === 0} onClick={() => onMoveItem(item.id, -1)} title={text.contextPack.moveLeft} type="button">
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" disabled={index === pack.items.length - 1} onClick={() => onMoveItem(item.id, 1)} title={text.contextPack.moveRight} type="button">
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-1 border-t border-border pt-2">
                {(["useful", "misleading", "unused"] as const).map((feedback) => (
                  <button
                    className={cn(
                      "h-6 rounded border px-1.5 text-[11px]",
                      item.feedback === feedback ? "border-accent bg-accent-soft text-accent" : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                    key={feedback}
                    onClick={() => onRecordFeedback(item.id, feedback)}
                    type="button"
                  >
                    {feedback}
                  </button>
                ))}
              </div>
            </article>
          )) : (
            <div className="flex h-[96px] min-w-[280px] items-center rounded-md border border-dashed border-border px-3 text-xs text-muted-foreground">
              {text.contextPack.emptyHint}
            </div>
          )}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
          <input
            className="h-8 min-w-0 rounded-md border border-border bg-background px-2 text-xs outline-none focus:border-accent"
            onChange={(event) => setNote(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.nativeEvent.isComposing && event.keyCode !== 229) submitNote();
            }}
            placeholder={text.contextPack.addNotePlaceholder}
            value={note}
          />
          <button className="inline-flex h-8 items-center gap-1 rounded-md border border-border px-2 text-xs hover:bg-muted" onClick={submitNote} type="button">
            <Plus className="h-3.5 w-3.5" />
            {text.contextPack.add}
          </button>
        </div>
      </div>
    </section>
  );
}

function CopyButton({ label, value }: { label: string; value: string }) {
  return (
    <button
      className={cn("inline-flex h-7 items-center gap-1 rounded-md border border-border px-2 text-xs", value.trim() ? "hover:bg-muted" : "opacity-50")}
      disabled={!value.trim()}
      onClick={() => {
        void window.navigator.clipboard?.writeText(value);
      }}
      type="button"
    >
      <Copy className="h-3.5 w-3.5" />
      {label}
    </button>
  );
}

function qualityTone(quality: ContextPack["items"][number]["quality"]) {
  if (quality === "verified") return "success";
  if (quality === "fromReverted") return "warning";
  return "muted";
}

function feedbackTone(feedback: ContextItemFeedback) {
  if (feedback === "useful") return "success";
  if (feedback === "misleading") return "danger";
  return "muted";
}
