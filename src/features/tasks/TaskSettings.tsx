import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import { tllRequest } from "../../lib/tauri/tll";
import type { TllOperations, TllPreview } from "../../types/tll";
import type { TllWorkspaceState } from "./useTllWorkspace";
import type { TaskCopy } from "./taskCopy";
import { inputClass } from "./TaskEditor";

type Management = "install" | "migration" | "rename";
export function TaskSettings({ store, copy }: { store: TllWorkspaceState; copy: TaskCopy }) {
  const [actor, setActor] = useState(store.project?.user ?? "");
  const registeredUser = store.project?.user;
  useEffect(() => { if (registeredUser) setActor(current => current || registeredUser); }, [registeredUser]);
  const [platforms, setPlatforms] = useState<string[]>([]); const [hooks, setHooks] = useState(false);
  const [preview, setPreview] = useState<{ kind: Management; data: TllPreview; options: { actor: string; platforms: string[]; hooks: boolean } } | null>(null);
  const [confirmed, setConfirmed] = useState(false); const [transaction, setTransaction] = useState("");
  const [advice, setAdvice] = useState("");
  const [transactionPreview, setTransactionPreview] = useState<TllOperations["transaction"][1]>(null);
  async function inspect(kind: Management) {
    setPreview(null); setConfirmed(false);
    const options = { actor, platforms, hooks };
    const data = await store.perform(() => kind === "install"
      ? tllRequest(store.repository, "installPreview", options, true)
      : tllRequest(store.repository, kind === "rename" ? "renamePreview" : "migrationPreview", {}, true));
    if (data) setPreview({ kind, data, options });
  }
  async function apply() {
    if (!preview || !confirmed) return;
    const input = { previewToken: preview.data.previewToken, confirmed: true as const };
    const result = await (preview.kind === "install" ? store.mutate("installApply", { ...preview.options, ...input })
      : store.mutate(preview.kind === "rename" ? "renameApply" : "migrationApply", input));
    if (result !== undefined) { setPreview(null); setConfirmed(false); }
  }
  return <div className="max-w-5xl space-y-4 p-5">
    <h2 className="font-semibold">{copy.project}</h2><p className="text-sm text-muted-foreground">{copy.gitOff}</p>
    {store.project?.legacy && <p className="text-sm text-warning">{copy.legacy}</p>}
    <label className="block text-xs">{copy.user}<input className={inputClass + " mt-1 max-w-sm"} value={actor} onChange={e => { setActor(e.target.value); setPreview(null); }} /></label>
    <fieldset className="space-y-2"><legend className="mb-2 text-xs">{copy.platform}</legend><div className="flex flex-wrap gap-4">{store.project?.platforms.map(platform => <label className="text-xs" key={platform}><input className="mr-1" type="checkbox" checked={platforms.includes(platform)} onChange={e => { setPlatforms(p => e.target.checked ? [...p, platform] : p.filter(v => v !== platform)); setPreview(null); }} />{platform}</label>)}</div></fieldset>
    <label className="block text-xs"><input className="mr-2" type="checkbox" checked={hooks} onChange={e => { setHooks(e.target.checked); setPreview(null); }} />{copy.hooks}</label>
    <div className="flex flex-wrap gap-2"><Button disabled={store.busy || !actor.trim() || store.project?.legacy} onClick={() => void inspect("install")}>{copy.preview}</Button><Button disabled={store.busy || store.project?.legacy} variant="outline" onClick={() => void inspect("migration")}>{copy.migration}</Button><Button disabled={store.busy || !store.project?.legacy} variant="outline" onClick={() => void inspect("rename")}>{copy.rename}</Button></div>
    {preview && <section className="space-y-3 border border-border p-3"><p className="text-xs text-muted-foreground">{copy.previewRequired}</p>
      {preview.data.conflicts?.map(c => <p className="text-sm text-danger" key={c}>{c}</p>)}
      <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(preview.data, null, 2)}</pre>
      <label className="block text-sm"><input className="mr-2" type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />{copy.confirm}</label>
      <Button disabled={!confirmed || store.busy || Boolean(preview.data.conflicts?.length)} onClick={() => void apply()}>{copy.apply}</Button></section>}
    <details className="border-t border-border pt-3"><summary className="cursor-pointer text-sm">{copy.recover}</summary><div className="mt-3 flex flex-wrap gap-2"><select aria-label={copy.transaction} className={inputClass + " max-w-md"} value={transaction} onChange={e => { setTransaction(e.target.value); setTransactionPreview(null); }}><option value="">{copy.transaction}</option>{store.project?.transactions.map(t => <option value={t.id} key={t.id}>{t.id} · {t.status}</option>)}</select><Button disabled={!transaction || store.busy} variant="outline" onClick={() => void store.perform(() => tllRequest(store.repository, "transaction", { id: transaction }, true)).then(value => { if (value) setTransactionPreview(value); })}>{copy.context}</Button><Button disabled={transactionPreview?.id !== transaction || !transaction || store.busy} onClick={() => void store.mutate("recover", { transaction, rollback: false, confirmed: true })}>{copy.recover}</Button><Button disabled={transactionPreview?.id !== transaction || !transaction || store.busy} variant="outline" onClick={() => void store.mutate("recover", { transaction, rollback: true, confirmed: true })}>{copy.rollback}</Button></div>{transactionPreview && <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap break-words text-xs">{JSON.stringify(transactionPreview, null, 2)}</pre>}</details>
    <details className="border-t border-border pt-3"><summary className="cursor-pointer text-sm">Plan / Goal</summary><Button className="mt-3" variant="outline" onClick={() => void store.perform(() => tllRequest(store.repository, "native", { confirmedPlan: true }, true)).then(v => { if (v) setAdvice(`${v.plan}\n${v.goal}`); })}>{copy.context}</Button><p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{advice}</p></details>
  </div>;
}
