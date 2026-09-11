import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { MoreHorizontal, Settings, ChevronDown } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { dshRequest } from "../../lib/tauri/dsh";
import type { DshChoice, DshModelState, DshUsage } from "../../types/dsh";
import { useVisualCopy } from "../../lib/i18n/visualCopy";
import { useAgentWorkspace } from "./AgentWorkspaceProvider";
import { DshSettings, dshError } from "./DshSettings";

interface Controls { models?: DshModelState; selected: string; select(value: string): void; refresh(): void; open(kind: "models" | "prompts"): void; create(): void; error: string; }
const DshControls = createContext<Controls | null>(null);
export function useDshControls() { const value = useContext(DshControls); if (!value) throw new Error("DSH controls require a provider"); return value; }

export function DshControlsProvider({ children }: { children: ReactNode }) {
  const { state, actions } = useAgentWorkspace();
  const [models, setModels] = useState<DshModelState>(), [selected, select] = useState(""), [error, setError] = useState("");
  const [settings, setSettings] = useState<"models" | "prompts">(), [generation, setGeneration] = useState(0);
  const isDsh = state.bindings.find(item => item.id === state.activeBindingId)?.templateId === "agent-template-dsh-lite";
  useEffect(() => {
    let active = true;
    if (isDsh) void dshRequest("modelState").then(value => { if (active) { setModels(value); setError(""); } }).catch(error => { if (active) setError(dshError(error)); });
    return () => { active = false; };
  }, [isDsh, generation]);
  const choices = modelChoices(models);
  function create() { const choice = choices.find(choice => choice.key === selected); void actions.newConversation(choice ? { provider: choice.provider, model: choice.model } : undefined); }
  return <DshControls.Provider value={{ models, selected, select, refresh: () => setGeneration(v => v + 1), open: setSettings, create, error }}>
    {children}
    {settings && <DshSettings kind={settings} close={() => { setSettings(undefined); setGeneration(v => v + 1); }} />}
  </DshControls.Provider>;
}
function modelChoices(models?: DshModelState): Array<DshChoice & { key: string; label: string }> {
  return models?.providers.flatMap(provider => (provider.configuredModels.length ? provider.configuredModels : provider.models.filter(model => provider.id === models.selected.provider && model.id === models.selected.model))
    .map(model => ({ provider: provider.id, model: model.id, key: JSON.stringify([provider.id, model.id]), label: provider.name + " · " + model.id }))) ?? [];
}

export function DshToolbar() {
  const { state, actions } = useAgentWorkspace(), controls = useDshControls(), copy = useVisualCopy();
  const [menu, setMenu] = useState(false), [title, setTitle] = useState<string>();
  const isDsh = state.bindings.find(item => item.id === state.activeBindingId)?.templateId === "agent-template-dsh-lite";
  const running = Boolean(state.activeRun && ["pending", "running", "waiting"].includes(state.activeRun.status));
  useEffect(() => { setMenu(false); setTitle(undefined); }, [state.activeConversationId]);
  if (!isDsh) return null;
  return <div className="ml-auto flex shrink-0 items-center">
    <Button aria-label={copy.more} title={copy.more} size="sm" variant="ghost" onClick={() => setMenu(true)}><MoreHorizontal className="h-4 w-4" /></Button>
    {menu && <Dialog title={copy.more} onClose={() => setMenu(false)} className="max-w-sm"><div className="flex flex-col gap-2">
      <Button variant="ghost" className="justify-start" onClick={() => { setMenu(false); controls.open("models"); }}>{copy.models}</Button>
      <Button variant="ghost" className="justify-start" onClick={() => { setMenu(false); controls.open("prompts"); }}>{copy.prompts}</Button>
      {state.dsh && <><Button variant="ghost" className="justify-start" disabled={running} onClick={() => { setMenu(false); setTitle(state.detail?.conversation.title ?? ""); }}>{copy.rename}</Button><Button variant="ghost" className="justify-start" disabled={running} onClick={() => { setMenu(false); void actions.changeConversation({ archived: !state.dsh?.archived }); }}>{state.dsh.archived ? copy.restore : copy.archive}</Button></>}
      {state.dsh && <DshUsageText usage={state.dsh.sessionUsage} />}
    </div></Dialog>}
    {title !== undefined && <Dialog title={copy.rename} onClose={() => setTitle(undefined)} className="max-w-md"><form className="space-y-4" onSubmit={e => { e.preventDefault(); if (title.trim()) void actions.changeConversation({ title: title.trim() }).then(() => setTitle(undefined)); }}><input aria-label={copy.rename} className="workbench-input" maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /><Button type="submit" disabled={running || !title.trim()}>{copy.save}</Button></form></Dialog>}
  </div>;
}
export function DshModelPicker() {
  const { state } = useAgentWorkspace(), controls = useDshControls(), copy = useVisualCopy();
  const isDsh = state.bindings.find(item => item.id === state.activeBindingId)?.templateId === "agent-template-dsh-lite";
  const [open, setOpen] = useState(false);
  if (!isDsh) return null;
  const provider = controls.models?.providers.find(p => p.id === state.dsh?.provider);
  return <><Button size="sm" variant="ghost" title={copy.currentModel} onClick={() => setOpen(true)}><Settings className="h-3.5 w-3.5" /><span className="max-w-48 truncate">{state.dsh ? (provider?.name ? provider.name + " · " : "") + state.dsh.model : copy.models}</span><ChevronDown className="h-3 w-3" /></Button>
    {open && <Dialog title={copy.models} onClose={() => setOpen(false)} className="max-w-lg"><div className="space-y-4">
      {state.dsh && <p className="break-words text-sm"><span className="text-muted-foreground">{copy.currentModel}: </span>{provider?.name} · {state.dsh.model}</p>}
      <label className="block text-xs text-muted-foreground">{copy.newModel}<select aria-label={copy.newModel} className="workbench-input mt-2" value={controls.selected} onChange={e => controls.select(e.target.value)}><option value="">{copy.defaultModel}</option>{modelChoices(controls.models).map(choice => <option key={choice.key} value={choice.key}>{choice.label}</option>)}</select></label>
      {controls.error && <p role="alert" className="text-sm text-danger">{controls.error}</p>}
      <Button variant="outline" onClick={() => { setOpen(false); controls.open("models"); }}>{copy.models}</Button>
    </div></Dialog>}
  </>;
}
export function DshUsageText({ usage, prefix }: { usage: DshUsage; prefix?: string }) {
  const copy = useVisualCopy();
  const count = (value: number | null) => value == null ? copy.notReported : value.toLocaleString();
  const fields = [[copy.input, usage.inputTokens], [copy.output, usage.outputTokens], [copy.total, usage.totalTokens], [copy.cacheRead, usage.cacheReadTokens], [copy.cacheWrite, usage.cacheWriteTokens], [copy.reasoning, usage.reasoningTokens], [copy.calls, usage.calls], [copy.reported, usage.reportedCalls]] as const;
  return <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">{prefix ?? copy.usage} · {count(usage.totalTokens)}{!usage.complete && " · " + copy.partialUsage}</summary><dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 tabular-nums">{fields.map(([label, value]) => <div key={label} className="flex justify-between gap-3"><dt>{label}</dt><dd>{count(value)}</dd></div>)}</dl></details>;
}
