import { useState } from "react";
import { Plus, Settings, RefreshCw } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { WorkbenchPanels } from "../../components/layout/WorkbenchPanels";
import { useVisualCopy } from "../../lib/i18n/visualCopy";
import type { Language } from "../../lib/i18n/copy";
import type { V2Data } from "../workspace/v2Model";
import type { PartialReviewContext } from "../workspace/reviewContextModel";
import { TaskEditor, inputClass } from "./TaskEditor";
import { TaskActivity } from "./TaskActivity";
import { TaskContext } from "./TaskContext";
import { TaskEvidence } from "./TaskEvidence";
import { TaskSettings } from "./TaskSettings";
import { taskCopy, type TaskCopy } from "./taskCopy";
import type { TllWorkspaceState } from "./useTllWorkspace";

interface Props { store: TllWorkspaceState; language: Language; data: V2Data; turnId?: string; filePath?: string; loadReview: () => void; navigate: (context: PartialReviewContext) => void }
export function TaskWorkspace({ store, language, data, turnId, filePath, navigate, loadReview }: Props) {
  const copy = taskCopy(language), visual = useVisualCopy();
  const [creating, setCreating] = useState(false), [activeOnly, setActiveOnly] = useState(true);
  const [tab, setTab] = useState<"goal" | "activity" | "context" | "evidence" | "project">("goal");
  const [createdTaskId, setCreatedTaskId] = useState<string>();
  const task = store.task;
  const visibleTasks = store.tasks.filter(t => !activeOnly || !["done", "cancelled"].includes(t.meta.status));
  if (!store.enabled) return <div className="grid h-full place-items-center p-8 text-sm text-muted-foreground">{copy.previewOnly}</div>;
  const left = <aside className="workspace-scrollbar flex h-full flex-col overflow-auto bg-rail p-3">
    <div className="mb-4 flex items-center gap-2"><Button className="flex-1" disabled={!store.project?.initialized || store.project?.legacy} onClick={() => { setCreating(true); setTab("goal"); }}><Plus className="h-4 w-4" />{copy.newTask}</Button><Button aria-label={copy.refresh} title={copy.refresh} size="sm" variant="ghost" disabled={store.busy || store.loading} onClick={() => void store.reload()}><RefreshCw className="h-4 w-4" /></Button></div>
    <select aria-label={copy.tasks} className={inputClass + " mb-3"} value={activeOnly ? "active" : "all"} onChange={e => setActiveOnly(e.target.value === "active")}><option value="active">{copy.active}</option><option value="all">{copy.all}</option></select>
    {!store.tasks.length && <p className="p-2 text-xs text-muted-foreground">{copy.noTasks}</p>}
    {!!store.tasks.length && !visibleTasks.length && <Button className="mb-3" size="sm" variant="ghost" onClick={() => setActiveOnly(false)}>{copy.all}</Button>}
    <ul className="flex-1 space-y-1">{visibleTasks.map(t => <li key={t.meta.id}><button data-task-id={t.meta.id} aria-current={task?.meta.id === t.meta.id ? "true" : undefined} className={`w-full rounded-md border-l-2 p-3 text-left ${task?.meta.id === t.meta.id ? "border-accent bg-selected" : "border-transparent hover:bg-muted"}`} onClick={() => { setCreating(false); setTab("goal"); navigate({ taskId: t.meta.id }); }}><span className="block break-words text-sm font-medium">{t.meta.title}</span><span className="mt-1 block text-xs text-muted-foreground">{copy.status[t.meta.status]}</span></button></li>)}</ul>
    <Button className="mt-4 w-full justify-start" variant="ghost" onClick={() => { setCreating(false); setTab("project"); }}><Settings className="h-4 w-4" />{copy.project}</Button>
  </aside>;
  return <WorkbenchPanels storageKey="adw.visual.tasks" left={left} toolbar={<nav className="workspace-scrollbar flex min-w-0 gap-1 overflow-auto">{(["goal", "activity", "context", "evidence"] as const).map(value => <button key={value} className="workbench-tab !h-8 !text-xs" aria-current={tab === value ? "page" : undefined} onClick={() => { setCreating(false); setTab(value); if (value === "evidence") loadReview(); }}>{value === "goal" ? visual.documents : copy[value]}</button>)}</nav>}>
    <section className="workspace-scrollbar h-full min-w-0 overflow-auto bg-background">
      {store.error && <p role="alert" className="m-4 whitespace-pre-wrap rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger">{store.error.code} · {store.error.message}</p>}
      {store.warnings.map(warning => <p className="m-4 text-xs text-warning" key={warning}>{warning}</p>)}
      {store.loading && <p role="status" className="px-6 py-2 text-xs text-muted-foreground">{copy.refresh}…</p>}
      {creating ? <CreateTask store={store} copy={copy} close={() => setCreating(false)} select={id => { setCreating(false); setCreatedTaskId(id); navigate({ taskId: id }); }} />
        : tab === "project" ? <TaskSettings store={store} copy={copy} />
        : !store.project?.initialized || store.project.legacy ? <div className="space-y-4 p-6"><p className="text-sm text-muted-foreground">{store.project?.legacy ? copy.legacy : copy.notEnabled}</p><Button onClick={() => setTab("project")}>{copy.project}</Button></div>
        : task ? <>{tab === "goal" && <TaskEditor key={store.repository + task.meta.id} task={task} store={store} copy={copy} initiallyEditing={createdTaskId === task.meta.id} />}{tab === "activity" && <TaskActivity key={task.meta.id} store={store} copy={copy} />}{tab === "context" && <TaskContext key={task.meta.id} store={store} copy={copy} />}{tab === "evidence" && <TaskEvidence key={task.meta.id} store={store} copy={copy} data={data} turnId={turnId} filePath={filePath} navigate={navigate} />}</>
        : <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-muted-foreground"><p>{copy.noTask}</p><Button onClick={() => setCreating(true)}>{copy.newTask}</Button></div>}
    </section>
  </WorkbenchPanels>;
}
function CreateTask({ store, copy, close, select }: { store: TllWorkspaceState; copy: TaskCopy; close: () => void; select: (id: string) => void }) {
  const [title, setTitle] = useState(""); const [id, setId] = useState(""); const [format, setFormat] = useState<"quick" | "standard">("quick");
  return <form className="max-w-2xl space-y-4 p-5" onSubmit={e => { e.preventDefault(); void store.mutate("create", { title, id: id || undefined, format }).then(t => { if (t) select(t.meta.id); }); }}><h2 className="font-semibold">{copy.newTask}</h2><label className="block text-xs">{copy.title}<input autoFocus className={inputClass + " mt-1"} value={title} onChange={e => setTitle(e.target.value)} required /></label><label className="block text-xs">{copy.id}<input className={inputClass + " mt-1"} value={id} onChange={e => setId(e.target.value)} /></label><select aria-label="Task format" className={inputClass} value={format} onChange={e => setFormat(e.target.value as typeof format)}><option value="quick">Quick · task.md</option><option value="standard">Standard · PRD + Plan</option></select><div className="flex gap-2"><Button type="submit" disabled={store.busy || !title.trim()}>{copy.create}</Button><Button variant="ghost" onClick={close}>{copy.cancel}</Button></div></form>;
}
