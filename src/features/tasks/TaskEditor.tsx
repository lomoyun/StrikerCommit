import { useEffect, useState } from "react";
import { Pencil, BookOpen, Save } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { MarkdownReader, CopyTextButton } from "../../components/ui/MarkdownReader";
import { useVisualCopy } from "../../lib/i18n/visualCopy";
import type { TllTask, TllStatus } from "../../types/tll";
import type { TllWorkspaceState } from "./useTllWorkspace";
import type { TaskCopy } from "./taskCopy";

export const inputClass = "w-full rounded-md border border-border bg-panel px-3 py-2 text-sm text-foreground outline-none focus:border-accent";

export function TaskEditor({ task, store, copy, initiallyEditing = false }: { task: TllTask; store: TllWorkspaceState; copy: TaskCopy; initiallyEditing?: boolean }) {
  const visual = useVisualCopy();
  const drafts = store.drafts, draftKey = JSON.stringify([store.repository, task.meta.id]);
  const draft = drafts.current.get(draftKey);
  const [prd, setPrd] = useState(draft?.prd ?? task.prd);
  const [plan, setPlan] = useState(draft?.plan ?? task.plan);
  const [revision, setRevision] = useState(draft?.revision ?? task.revision);
  const [title, setTitle] = useState(draft?.title ?? task.meta.title);
  const [status, setStatus] = useState<TllStatus>(draft?.status ?? task.meta.status);
  const [document, setDocument] = useState<"prd" | "plan">("prd");
  const [editing, setEditing] = useState(initiallyEditing || (!task.prd.trim() && !task.plan.trim()));
  const [baseline, setBaseline] = useState({ prd: task.prd, plan: task.plan, title: task.meta.title, status: task.meta.status });
  const dirty = prd !== baseline.prd || plan !== baseline.plan || title !== baseline.title || status !== baseline.status;
  const stale = revision !== task.revision;
  const content = document === "prd" ? prd : plan;
  useEffect(() => { drafts.current.set(draftKey, { prd, plan, revision, title, status }); }, [drafts, draftKey, prd, plan, revision, title, status]);
  async function save() {
    const snapshot = { prd, plan, title, status };
    const result = await store.mutate("update", { id: task.meta.id, expectedRevision: revision, prd, plan, metadata: { title, status } });
    if (result) { setRevision(result.revision); setBaseline(snapshot); }
  }
  function loadLatest() {
    if (dirty && !window.confirm(copy.changed + "\n" + copy.reloadVersion + "?")) return;
    const next = { prd: task.prd, plan: task.plan, title: task.meta.title, status: task.meta.status };
    setPrd(next.prd); setPlan(next.plan); setTitle(next.title); setStatus(next.status); setRevision(task.revision); setBaseline(next);
  }
  return <div className="mx-auto flex w-full max-w-5xl flex-col gap-5 p-4 md:p-6">
    {stale && <div role="status" className="flex flex-wrap items-center gap-3 rounded-md border border-warning/30 bg-warning-soft p-3 text-sm text-warning">{copy.changed}<Button onClick={loadLatest} size="sm" variant="outline">{copy.reloadVersion}</Button></div>}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex gap-1" role="tablist" aria-label="Document">
        {(["prd", "plan"] as const).map(value => <button key={value} role="tab" aria-selected={document === value} className="workbench-tab" onClick={() => setDocument(value)}>{value === "prd" ? "PRD" : "Plan"}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span role="status" className={`text-xs ${dirty || stale ? "text-warning" : "text-muted-foreground"}`}>{store.busy ? visual.saving : dirty ? visual.unsaved : visual.saved}</span>
        <CopyTextButton text={content} />
        <Button size="sm" variant="outline" onClick={() => setEditing(!editing)}>{editing ? <BookOpen className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}{editing ? visual.read : visual.edit}</Button>
        {editing && <Button size="sm" disabled={store.busy || stale || task.format === "legacy" || !title.trim() || !dirty} onClick={() => void save()}><Save className="h-3.5 w-3.5" />{copy.save}</Button>}
      </div>
    </div>
    {editing && <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_160px]">
      <label className="text-xs text-muted-foreground">{copy.title}<input aria-label={copy.title} className={inputClass + " mt-1"} value={title} onChange={e => setTitle(e.target.value)} /></label>
      <label className="text-xs text-muted-foreground">{visual.active}<select aria-label="Task status" className={inputClass + " mt-1"} value={status} onChange={e => setStatus(e.target.value as TllStatus)}>
        {(["draft", "doing", "blocked", "cancelled"] as const).map(value => <option key={value} value={value}>{copy.status[value]}</option>)}
        {task.meta.status === "done" && <option value="done">{copy.status.done}</option>}
      </select></label>
    </div>}
    <section className="min-w-0 rounded-lg border border-border bg-panel p-5 md:p-8" aria-label={document === "prd" ? copy.prd : copy.plan}>
      {editing ? <textarea aria-label={document === "prd" ? copy.prd : copy.plan} className="min-h-[360px] w-full resize-y bg-transparent font-mono text-[13px] leading-6 outline-none" value={content} onChange={e => document === "prd" ? setPrd(e.target.value) : setPlan(e.target.value)} />
        : content.trim() ? <MarkdownReader content={content} /> : <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-muted-foreground"><p>{visual.noDocument}</p><Button variant="outline" onClick={() => setEditing(true)}>{visual.editDocument}</Button></div>}
    </section>
    {editing && document === "plan" && <label className="text-xs text-muted-foreground">{copy.importPlan}<input aria-label={copy.importPlan} accept=".md,.txt" className="ml-3 max-w-full" type="file" onChange={e => { const file = e.target.files?.[0]; if (file) void file.text().then(setPlan); }} /></label>}
    <div className="flex flex-wrap items-center gap-3 border-t border-border pt-4">
      <Button disabled={store.busy || stale} onClick={() => void store.start()} variant="outline">{copy.start}</Button>
      {task.format === "quick" && <Button disabled={store.busy || stale || dirty} onClick={() => void store.mutate("expand", { id: task.meta.id, expectedRevision: revision })} variant="ghost">{copy.expand}</Button>}
      <span className="text-xs text-muted-foreground">{store.hasSession ? copy.workSession : copy.needsSession}</span>
    </div>
    <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">{visual.metadata}</summary><dl className="mt-3 grid grid-cols-[100px_minmax(0,1fr)] gap-2"><dt>Task</dt><dd className="break-all">{task.meta.id}</dd><dt>{visual.format}</dt><dd>{task.format}</dd><dt>Revision</dt><dd className="break-all font-mono">{revision}</dd><dt>{visual.active}</dt><dd>{task.meta.owner} · {copy.status[task.meta.status]}</dd></dl></details>
  </div>;
}
