import { useCallback, useEffect, useRef, useState } from "react";
import { listTllLinks, tllRequest, saveTllLink, removeTllLink } from "../../lib/tauri/tll";
import type { TllContext, TllEvent, TllEventType, TllLink, TllLinkInput, TllOperations, TllProject, TllTask, TllTaskSummary } from "../../types/tll";
import type { AppError } from "../../types/contracts";

export interface TaskDraft { prd: string; plan: string; revision: string; title: string; status: TllTask["meta"]["status"] }
// A repository refresh can temporarily unmount the workbench. Keep unsaved text
// for this window's lifetime; TaskEditor keys entries by repository and task.
const windowTaskDrafts = new Map<string, TaskDraft>();
interface State { project: TllProject | null; tasks: TllTaskSummary[]; task: TllTask | null; links: TllLink[]; events: TllEvent[]; context: TllContext | null; loading: boolean; busy: boolean; error: AppError | null; warnings: string[] }
const empty: State = { project: null, tasks: [], task: null, links: [], events: [], context: null, loading: false, busy: false, error: null, warnings: [] };
export function useTllWorkspace(repository: string, taskId: string | undefined, enabled: boolean) {
  const [state, setState] = useState<State>(empty);
  const epoch = useRef(0);
  const sessions = useRef(new Map<string, string>());
  const drafts = useRef(windowTaskDrafts);
  const key = `${repository}:${taskId ?? ""}`;
  const activeKey = useRef(key); activeKey.current = key;
  const locked = useRef(false);
  const retry = useRef<{ fingerprint: string; key: string; revision: string } | null>(null);

  const reload = useCallback(async () => {
    if (!enabled) { setState(empty); return; }
    const ticket = ++epoch.current;
    setState(s => ({ ...s, loading: true, error: null }));
    try {
      const project = await tllRequest(repository, "project", {}, true);
      const listed = project.initialized && !project.legacy ? await tllRequest(repository, "list", {}, true) : { tasks: [], warnings: [] };
      const task = taskId && listed.tasks.some(t => t.meta.id === taskId) ? await tllRequest(repository, "show", { id: taskId }, true) : null;
      const links = task ? await listTllLinks(repository, task.meta.id) : [];
      if (ticket === epoch.current) setState(s => ({ ...s, project, tasks: listed.tasks, task, links, warnings: listed.warnings, loading: false }));
    } catch (cause) { if (ticket === epoch.current) setState(s => ({ ...s, loading: false, error: errorOf(cause) })); }
  }, [enabled, repository, taskId]);
  useEffect(() => {
    const generation = epoch;
    setState(empty); void reload();
    const refresh = () => { if (!locked.current) void reload(); };
    window.addEventListener("focus", refresh);
    return () => { generation.current++; window.removeEventListener("focus", refresh); };
  }, [reload]);

  async function perform<T>(work: () => Promise<T>): Promise<T | undefined> {
    if (locked.current || !enabled) return undefined;
    locked.current = true;
    const before = key;
    setState(s => ({ ...s, busy: true, error: null }));
    try {
      const result = await work();
      if (activeKey.current === before) return result;
    } catch (cause) { if (activeKey.current === before) setState(s => ({ ...s, error: errorOf(cause) })); }
    finally { locked.current = false; if (activeKey.current === before) setState(s => ({ ...s, busy: false })); }
    return undefined;
  }
  async function mutate<K extends keyof TllOperations>(operation: K, input: TllOperations[K][0]) {
    return perform(async () => { const result = await tllRequest(repository, operation, input); if (activeKey.current === key) await reload(); return result; });
  }
  async function start() {
    if (!state.task) return;
    const result = await mutate("start", { id: state.task.meta.id, expectedRevision: state.task.revision, session: sessions.current.get(key) });
    if (result) sessions.current.set(key, result.session.id);
  }
  async function record(type: TllEventType, summary: string, evidence: Record<string, unknown>) {
    if (!state.task || !sessions.current.has(key)) return false;
    const fingerprint = JSON.stringify([key, type, summary, evidence]);
    if (retry.current?.fingerprint !== fingerprint) retry.current = { fingerprint, key: window.crypto.randomUUID(), revision: state.task.revision };
    const result = await mutate("checkpoint", { id: state.task.meta.id, session: sessions.current.get(key)!,
      event: { schemaVersion: 1, type, summary, expectedRevision: retry.current.revision, key: retry.current.key, evidence } });
    if (result) { retry.current = null; return true; }
    return false;
  }
  async function loadContext(specs: string[] = [], budget = 16384) {
    if (!taskId) return;
    const value = await perform(() => tllRequest(repository, "context", { id: taskId, specs, budget }, true));
    if (value) setState(s => ({ ...s, context: value }));
    return value;
  }
  async function loadEvents() {
    if (!taskId) return;
    const value = await perform(() => tllRequest(repository, "trace", { id: taskId }, true));
    if (Array.isArray(value)) setState(s => ({ ...s, events: value }));
  }
  async function assign(input: Pick<TllLinkInput, "kind" | "targetId" | "turnId" | "filePath" | "reason">) {
    if (!state.task) return;
    const links = await perform(() => saveTllLink({ ...input, taskId: state.task!.meta.id, taskRevision: state.task!.revision, repositoryPath: repository }));
    if (links) setState(s => ({ ...s, links }));
  }
  async function unlink(id: string) { await perform(async () => { await removeTllLink(repository, id); if (activeKey.current === key) await reload(); }); }
  return { ...state, repository, enabled, drafts, hasSession: sessions.current.has(key), reload, mutate, perform, start, record, loadContext, loadEvents, assign, unlink };
}
export type TllWorkspaceState = ReturnType<typeof useTllWorkspace>;
function errorOf(cause: unknown): AppError {
  if (cause && typeof cause === "object" && "message" in cause) return { code: "code" in cause ? String(cause.code) : "TLL_FAILED", message: String(cause.message), recoverable: true };
  return { code: "TLL_FAILED", message: String(cause), recoverable: true };
}
