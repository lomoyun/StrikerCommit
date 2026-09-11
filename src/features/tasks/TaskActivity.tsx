import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { tllRequest } from "../../lib/tauri/tll";
import type { TllEventType, TllEvent } from "../../types/tll";
import type { TllWorkspaceState } from "./useTllWorkspace";
import type { TaskCopy } from "./taskCopy";
import { inputClass } from "./TaskEditor";
const activityDrafts = new Map<string, { type: TllEventType; summary: string; command: string; result: string }>();
export function TaskActivity({ store, copy }: { store: TllWorkspaceState; copy: TaskCopy }) {
  const key = JSON.stringify([store.repository, store.task?.meta.id]), cached = activityDrafts.get(key);
  const [type, setType] = useState<TllEventType>(cached?.type ?? "checkpoint");
  const [summary, setSummary] = useState(cached?.summary ?? ""); const [command, setCommand] = useState(cached?.command ?? ""); const [result, setResult] = useState(cached?.result ?? "");
  useEffect(() => { activityDrafts.set(key, { type, summary, command, result }); }, [key, type, summary, command, result]);
  const [detail, setDetail] = useState<TllEvent | null>(null);
  async function record() { if (await store.record(type, summary, { source: "reported", command, result: result || "not-run" })) { setSummary(""); await store.loadEvents(); } }
  async function inspect(eventId: string) {
    const event = await store.perform(() => tllRequest(store.repository, "trace", { id: store.task!.meta.id, eventId }, true));
    if (event && !Array.isArray(event)) setDetail(event);
  }
  return <div className="space-y-4 p-4">
    <p className="text-sm text-muted-foreground">{copy.reported}</p>
    <fieldset className="grid gap-3 border border-border p-3" disabled={store.busy}>
      <div className="flex gap-3"><select aria-label="Event type" className={inputClass + " max-w-52"} value={type} onChange={e => setType(e.target.value as TllEventType)}>{Object.entries(copy.events).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        <Button onClick={() => void store.start()} variant="outline">{copy.start}</Button></div>
      <label className="text-xs">{copy.summary}<textarea className={inputClass + " mt-1 min-h-24"} value={summary} onChange={e => setSummary(e.target.value)} /></label>
      <div className="grid gap-3 lg:grid-cols-2"><label className="text-xs">{copy.command}<input className={inputClass} value={command} onChange={e => setCommand(e.target.value)} /></label><label className="text-xs">{copy.result}<input className={inputClass} value={result} onChange={e => setResult(e.target.value)} /></label></div>
      {type === "done" && <p className="text-sm text-warning">{copy.finishNote}</p>}
      <div><Button disabled={!summary.trim() || !store.hasSession} onClick={() => void record()}>{copy.record}</Button><span className="ml-3 text-xs text-muted-foreground">{store.hasSession ? copy.workSession : copy.needsSession}</span></div>
    </fieldset>
    <Button disabled={store.busy} onClick={() => void store.loadEvents()} variant="outline">{copy.loadEvents}</Button>
    {!store.events.length && <p className="text-sm text-muted-foreground">{copy.noEvents}</p>}
    <ol className="divide-y divide-border">{store.events.map(event => <li key={event.id} className="py-3"><button className="text-left text-sm hover:text-accent" onClick={() => void inspect(event.id)}><span className="font-medium">{copy.events[event.type]}</span> · {event.summary}</button><p className="mt-1 text-xs text-muted-foreground">{event.actor.human} · {event.actor.platform} · {event.at} · {event.session.slice(0, 8)} / {event.seq}</p></li>)}</ol>
    {detail && <details open className="border border-border p-3"><summary className="cursor-pointer text-sm">{detail.summary}</summary><pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(detail, null, 2)}</pre></details>}
  </div>;
}
