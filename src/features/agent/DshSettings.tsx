import { useEffect, useState, type ReactNode, useContext } from 'react';
import { UiLanguage } from "../../lib/i18n/visualCopy";
import { Dialog } from "../../components/ui/Dialog";
import { Button } from '../../components/ui/Button';
import { dshRequest } from '../../lib/tauri/dsh';
import type { DshModelState, DshPromptState, DshProvider } from '../../types/dsh';

export const dshField = 'w-full rounded-md border border-border bg-panel px-3 py-2 text-sm text-foreground disabled:opacity-60';
export function dshError(error: unknown) { return error && typeof error === 'object' && 'message' in error ? String(error.message) : String(error); }
export function DshSettings({ kind, close }: { kind: 'models' | 'prompts'; close(): void }) {
  const t = useSettingsCopy();
  return <Dialog title={kind === 'models' ? t('模型设置') : t('提示词设置')} onClose={close} className="max-w-4xl">{kind === 'models' ? <Models /> : <Prompts />}</Dialog>;
}

interface Draft { provider?: string; name: string; baseURL: string; api: string; apiKey: string; modelId: string; contextWindow: string; maxTokens: string }
const empty: Draft = { name: '', baseURL: '', api: 'openai-completions', apiKey: '', modelId: '', contextWindow: '', maxTokens: '' };
function Models() {
  const t = useSettingsCopy();
  const [state, setState] = useState<DshModelState>(); const [draft, setDraft] = useState<Draft>(empty);
  const [dirty, setDirty] = useState(false); const [busy, setBusy] = useState(false); const [message, setMessage] = useState('');
  const [candidates, setCandidates] = useState<string[]>([]);
  async function reload() { const result = await dshRequest('modelState'); setState(result); return result; }
  useEffect(() => { void reload().catch(error => setMessage(dshError(error))); }, []);
  function edit(provider?: DshProvider, modelId?: string) {
    if (dirty && !window.confirm(t("当前编辑尚未保存，是否切换并放弃这些编辑？"))) return;
    const model = provider?.configuredModels.find(item => item.id === modelId) ?? provider?.configuredModels[0];
    setDraft(provider ? { provider: provider.id, name: provider.name, baseURL: provider.baseURL, api: provider.api || 'openai-completions', apiKey: '',
      modelId: model?.id ?? '', contextWindow: String(model?.contextWindow ?? ''), maxTokens: String(state?.modelLimits.find(item => item.provider === provider.id && item.model === model?.id)?.maxTokens ?? model?.maxTokens ?? '') } : empty);
    setDirty(false); setCandidates([]); setMessage('');
  }
  function field<K extends keyof Draft>(key: K, value: Draft[K]) { setDraft(current => ({ ...current, [key]: value })); setDirty(true); }
  async function save() {
    if (!state) return; setBusy(true); setMessage('');
    try {
      const existing = state.providers.find(item => item.id === draft.provider);
      const saved = await dshRequest('modelConnection', { ...draft, contextWindow: Number(draft.contextWindow), maxTokens: Number(draft.maxTokens), revision: existing?.revision ?? state.providerRevision });
      if (saved.partial) { setMessage(saved.message ?? t("连接部分保存，请重试")); await reload(); return; }
      const fresh = await reload(); const provider = fresh.providers.find(item => item.id === saved.provider);
      if (!provider) throw new Error(t("连接已保存，列表尚未更新，请刷新确认"));
      const model = await dshRequest('modelSave', { provider: provider.id, modelId: draft.modelId, contextWindow: Number(draft.contextWindow), maxTokens: Number(draft.maxTokens), revision: provider.revision, limitsRevision: fresh.limitsRevision });
      setDraft(current => ({ ...current, provider: provider.id, apiKey: '' }));
      if (model.partial) { setMessage(model.message ?? t("模型输出上限尚未保存")); await reload(); return; }
      setDirty(false); await reload(); setMessage(t("连接与模型已保存。可将模型设为默认后新建对话。"));
    } catch (error) { setMessage(dshError(error)); } finally { setBusy(false); }
  }
  async function select(provider: string, model: string) {
    if (!state) return; setBusy(true);
    try { await dshRequest('modelSelection', { provider, model, revision: state.revision }); await reload(); setMessage(t("已更新新对话的默认模型。")); }
    catch (error) { setMessage(dshError(error)); } finally { setBusy(false); }
  }
  async function catalog() {
    if (!draft.provider) return; setBusy(true);
    try { const result = await dshRequest('modelCatalog', { provider: draft.provider }); setCandidates(result.models.map(item => item.id)); setMessage(result.message); }
    catch (error) { setMessage(dshError(error)); } finally { setBusy(false); }
  }
  const providers = state?.providers.filter(p => p.configuredModels.length || p.credential.configured || p.id === state.selected.provider) ?? [];
  return <div className="space-y-4 text-sm">
    <p className="text-muted-foreground">{t("连接与密钥由 DSH 管理。修改默认模型影响新对话；修改连接地址或密钥会影响该连接后续请求。")}</p>
    <div className="grid gap-5 md:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="space-y-3"><Button size="sm" onClick={() => edit()}>{t("新增连接")}</Button>{providers.map(p => <div key={p.id} className="space-y-2 rounded-lg border border-border p-3">
        <button className="w-full text-left font-medium" onClick={() => edit(p)}>{p.name}</button><p className="text-xs text-muted-foreground">{p.credential.configured ? t("密钥已配置") : t("未配置密钥")}</p>
        {(p.configuredModels.length ? p.configuredModels : p.models.filter(m => m.id === state?.selected.model)).map(m => <div key={m.id} className="space-y-1"><button className="max-w-full truncate text-left text-xs" onClick={() => edit(p, m.id)}>{m.id}</button><Button size="sm" variant="ghost" disabled={busy || (state?.selected.provider === p.id && state?.selected.model === m.id)} onClick={() => void select(p.id, m.id)}>{state?.selected.provider === p.id && state?.selected.model === m.id ? t("默认模型") : t("设为默认")}</Button></div>)}
      </div>)}</aside>
      <form className="space-y-3" onSubmit={event => { event.preventDefault(); void save(); }}>
        <Label title={t("连接名称")}><input required className={dshField} value={draft.name} onChange={e => field('name', e.target.value)} /></Label>
        <Label title={t("服务地址")}><input required className={dshField} placeholder="https://…/v1" value={draft.baseURL} onChange={e => field('baseURL', e.target.value)} /></Label>
        <Label title={t("协议")}><select className={dshField} value={draft.api} onChange={e => field('api', e.target.value)}><option value="openai-completions">{t("OpenAI Chat Completions 兼容")}</option><option value="openai-responses">{t("OpenAI Responses 兼容")}</option><option value="anthropic-messages">Anthropic Messages</option></select></Label>
        <Label title={t("API Key（留空保留已有密钥）")}><input type="password" autoComplete="off" className={dshField} value={draft.apiKey} onChange={e => field('apiKey', e.target.value)} /></Label>
        <Label title={t("模型 ID")}><input required list="dsh-model-candidates" className={dshField} value={draft.modelId} onChange={e => field('modelId', e.target.value)} /><datalist id="dsh-model-candidates">{candidates.map(id => <option key={id} value={id} />)}</datalist></Label>
        <div className="grid grid-cols-2 gap-3"><Label title={t("上下文长度（Token）")}><input required type="number" min="1" className={dshField} value={draft.contextWindow} onChange={e => field('contextWindow', e.target.value)} /></Label><Label title={t("最大输出（Token）")}><input required type="number" min="1" className={dshField} value={draft.maxTokens} onChange={e => field('maxTokens', e.target.value)} /></Label></div>
        <p className="text-xs text-muted-foreground">{t("容量请按服务商规格填写。获取模型仅检查目录接口，不调用推理。")}</p>
        <div className="flex flex-wrap gap-2"><Button type="submit" disabled={!state || busy}>{t("保存连接与模型")}</Button><Button type="button" variant="outline" disabled={busy || !draft.provider} onClick={() => void catalog()}>{t("获取模型")}</Button><Button type="button" variant="ghost" disabled={busy} onClick={() => void reload().catch(error => setMessage(dshError(error)))}>{t("刷新版本（保留编辑）")}</Button></div>
      </form>
    </div>{message && <p role="status" className="whitespace-pre-wrap break-words text-sm text-accent">{message}</p>}
  </div>;
}
function Prompts() {
  const t = useSettingsCopy();
  const [saved, setSaved] = useState<DshPromptState>(); const [mode, setMode] = useState<DshPromptState['mode']>('inherit'); const [text, setText] = useState('');
  const [preview, setPreview] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  async function load(reset: boolean) { const current = await dshRequest('promptState'); setSaved(current); if (reset) { setMode(current.mode); setText(current.text); setPreview(current.preview.system); } }
  useEffect(() => { void load(true).catch(error => setMessage(dshError(error))); }, []);
  async function perform(save: boolean) { setBusy(true); setMessage(''); try {
    const draft = { mode, text, revision: saved?.revision };
    if (save) { await dshRequest('promptSave', draft); await load(false); setMessage(t("已保存，影响新建对话。")); }
    else setPreview((await dshRequest('promptPreview', draft)).system);
  } catch (error) { setMessage(dshError(error)); } finally { setBusy(false); } }
  return <div className="space-y-4"><p className="text-sm text-muted-foreground">{t("已有对话保留创建时的提示词。预览不会调用模型，也不会改变工具权限。")}</p>
    <Label title={t("覆盖方式")}><select className={dshField} value={mode} onChange={e => setMode(e.target.value as DshPromptState['mode'])}><option value="inherit">{t("使用默认")}</option><option value="persona">{t("覆盖角色描述")}</option><option value="complete">{t("完整覆盖 System Prompt")}</option></select></Label>
    <Label title={t("提示词")}><textarea className={dshField + ' min-h-48'} disabled={mode === 'inherit'} value={text} onChange={e => setText(e.target.value)} /></Label>
    <div className="flex gap-2"><Button disabled={busy || !saved} onClick={() => void perform(true)}>{t("保存提示词")}</Button><Button variant="outline" disabled={busy} onClick={() => void perform(false)}>{t("预览")}</Button><Button variant="ghost" disabled={busy} onClick={() => void load(false).catch(error => setMessage(dshError(error)))}>{t("刷新版本（保留编辑）")}</Button></div>
    {message && <p role="status" className="text-sm text-accent">{message}</p>}<details><summary className="cursor-pointer text-sm">{t("实际组装预览")}</summary><pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs">{preview}</pre></details>
  </div>;
}
function Label({ title, children }: { title: string; children: ReactNode }) { return <label className="block space-y-1.5 text-xs text-muted-foreground"><span>{title}</span>{children}</label>; }


const settingsEnglish: Record<string, string> = {
  "模型设置": "Model settings",
  "提示词设置": "Prompt settings",
  "关闭": "Close",
  "当前编辑尚未保存，是否切换并放弃这些编辑？": "Unsaved edits will be discarded. Switch connection?",
  "连接部分保存，请重试": "Connection partially saved. Retry.",
  "连接已保存，列表尚未更新，请刷新确认": "Connection saved. Refresh to update the list.",
  "模型输出上限尚未保存": "Model output limit was not saved.",
  "连接与模型已保存。可将模型设为默认后新建对话。": "Connection and model saved. Set it as default for new conversations.",
  "已更新新对话的默认模型。": "Default model updated for new conversations.",
  "连接与密钥由 DSH 管理。修改默认模型影响新对话；修改连接地址或密钥会影响该连接后续请求。": "DSH manages connections and credentials. Default model changes affect new conversations; connection changes affect subsequent requests.",
  "新增连接": "Add connection",
  "密钥已配置": "Credential configured",
  "未配置密钥": "No credential",
  "默认模型": "Default model",
  "设为默认": "Set as default",
  "连接名称": "Connection name",
  "服务地址": "Service URL",
  "协议": "Protocol",
  "OpenAI Chat Completions 兼容": "OpenAI Chat Completions compatible",
  "OpenAI Responses 兼容": "OpenAI Responses compatible",
  "API Key（留空保留已有密钥）": "API key (leave blank to keep existing)",
  "模型 ID": "Model ID",
  "上下文长度（Token）": "Context window (tokens)",
  "最大输出（Token）": "Maximum output (tokens)",
  "容量请按服务商规格填写。获取模型仅检查目录接口，不调用推理。": "Use the provider's documented limits. Fetching models only queries the catalog.",
  "保存连接与模型": "Save connection and model",
  "获取模型": "Fetch models",
  "刷新版本（保留编辑）": "Refresh revision (keep edits)",
  "已保存，影响新建对话。": "Saved for new conversations.",
  "已有对话保留创建时的提示词。预览不会调用模型，也不会改变工具权限。": "Existing conversations retain their original prompt. Preview does not call a model or change tool permissions.",
  "覆盖方式": "Override mode",
  "使用默认": "Use default",
  "覆盖角色描述": "Override persona",
  "完整覆盖 System Prompt": "Replace system prompt",
  "提示词": "Prompt",
  "保存提示词": "Save prompt",
  "预览": "Preview",
  "实际组装预览": "Assembled prompt preview"
};
function useSettingsCopy() { const language = useContext(UiLanguage); return (value: string) => language === "zh" ? value : settingsEnglish[value] ?? value; }
