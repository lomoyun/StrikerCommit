import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { tllRequest } from "../../lib/tauri/tll";
import type { TllWorkspaceState } from "./useTllWorkspace";
import type { TaskCopy } from "./taskCopy";
import { inputClass } from "./TaskEditor";
export function TaskContext({ store, copy }: { store: TllWorkspaceState; copy: TaskCopy }) {
  const [specs, setSpecs] = useState(""); const [budget, setBudget] = useState(16384);
  const [full, setFull] = useState(""); const [copied, setCopied] = useState(false);
  const paths = specs.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  async function read(path: string, revision: string) {
    const result = await store.perform(() => tllRequest(store.repository, "readContextFile", { id: store.task!.meta.id, path, revision, specs: paths }, true));
    if (result) setFull(result.content);
  }
  return <div className="space-y-4 p-4">
    <label className="block text-sm">{copy.specs}<textarea className={inputClass + " mt-2 h-20"} value={specs} onChange={e => setSpecs(e.target.value)} /></label>
    <div className="flex items-end gap-3"><label className="text-xs">{copy.budget}<input className={inputClass + " max-w-40"} type="number" min={1024} max={1048576} value={budget} onChange={e => setBudget(Number(e.target.value))} /></label><Button disabled={store.busy} onClick={() => void store.loadContext(paths, budget)}>{copy.loadContext}</Button>
      {store.context && <Button variant="outline" onClick={() => void navigator.clipboard.writeText(JSON.stringify(store.context, null, 2)).then(() => setCopied(true))}>{copied ? copy.copied : copy.copy}</Button>}</div>
    {store.context && <><p className="text-xs text-muted-foreground">{new TextEncoder().encode(JSON.stringify(store.context)).length} bytes · {store.context.task?.revision.slice(0, 12)}</p>
      {store.context.warnings.map(w => <p key={w} className="text-xs text-warning">{w}</p>)}
      {store.context.sections.map(section => <details key={section.path} className="border border-border p-3"><summary className="cursor-pointer break-all font-mono text-xs">{section.path} · {section.revision.slice(0, 12)}</summary>
        {section.content !== undefined ? <pre className="mt-2 max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{section.content}</pre> : <div className="mt-3 text-sm text-warning">{copy.omitted}{!section.path.includes("#") && <Button className="ml-3" onClick={() => void read(section.path, section.revision)} size="sm" variant="outline">{copy.readFull}</Button>}</div>}</details>)}</>}
    {full && <pre className="max-h-96 overflow-auto whitespace-pre-wrap border border-border p-3 text-xs">{full}</pre>}
  </div>;
}
