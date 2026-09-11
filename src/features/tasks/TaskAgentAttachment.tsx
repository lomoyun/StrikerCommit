import { useState } from "react";
import { Paperclip, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { tllRequest, saveTllLink } from "../../lib/tauri/tll";
import type { Language } from "../../lib/i18n/copy";
import { visualCopy } from "../../lib/i18n/visualCopy";
import type { ContextPackItem } from "../workspace/contextPackModel";
import { useAgentWorkspace } from "../agent/AgentWorkspaceProvider";
import type { TllWorkspaceState } from "./useTllWorkspace";
import { taskAgentBudget, taskAgentMessage, type TaskAttachment } from "./taskAgentContext";

export function TaskAgentAttachment({ store, language, evidence, attachment, setAttachment }: { store: TllWorkspaceState; language: Language; evidence: ContextPackItem[]; attachment: TaskAttachment | null; setAttachment: (value: TaskAttachment | null) => void }) {
  const { state } = useAgentWorkspace(), copy = visualCopy(language);
  const [includeReview, setIncludeReview] = useState(false), [error, setError] = useState(""), [busy, setBusy] = useState(false), [open, setOpen] = useState(false);
  async function preview() {
    if (!store.task || !state.activeConversationId) return;
    setBusy(true); setError(""); setAttachment(null);
    const taskId = store.task.meta.id, conversationId = state.activeConversationId;
    try {
      const context = await tllRequest(store.repository, "context", { id: taskId, budget: 16384 }, true);
      const value: TaskAttachment = { taskId, revision: context.task!.revision, conversationId, context, evidence: includeReview ? evidence : [] };
      taskAgentMessage("", value);
      await saveTllLink({ repositoryPath: store.repository, taskId, taskRevision: value.revision, kind: "conversation", targetId: conversationId, reason: "User explicitly selected task context for this conversation" });
      setAttachment(value); await store.reload();
    } catch (cause) { setError(cause && typeof cause === "object" && "message" in cause ? String(cause.message) : String(cause)); }
    finally { setBusy(false); }
  }
  const valid = attachment && attachment.taskId === store.task?.meta.id && attachment.conversationId === state.activeConversationId;
  const stale = Boolean(attachment && (!valid || attachment.revision !== store.task?.revision));
  if (!store.task && !attachment) return null;
  return <>
    <Button size="sm" variant="ghost" className={stale ? "text-warning" : valid ? "text-accent" : ""} onClick={() => setOpen(true)} title={stale ? copy.contextStale : valid ? copy.contextReady : copy.noContext}>
      {stale ? <AlertCircle className="h-3.5 w-3.5" /> : valid ? <CheckCircle2 className="h-3.5 w-3.5" /> : <Paperclip className="h-3.5 w-3.5" />}
      {copy.context}{valid && attachment.evidence.length ? ` · ${attachment.evidence.length}` : ""}
    </Button>
    {stale && <span role="status" className="text-xs text-warning">{copy.contextStale}</span>}
    {open && <Dialog title={copy.context} onClose={() => setOpen(false)}>
      <div className="space-y-4 text-sm">
        <p className="font-medium">{store.task?.meta.title ?? copy.contextSelect}</p>
        <label className="flex items-center gap-2 text-muted-foreground"><input type="checkbox" checked={includeReview} onChange={e => { setIncludeReview(e.target.checked); setAttachment(null); }} />{copy.reviewMaterials} ({evidence.length})</label>
        <div className="flex flex-wrap gap-2"><Button disabled={!store.task || !state.activeConversationId || busy} onClick={() => void preview()}>{busy ? copy.pending : copy.attach}</Button>{attachment && <Button variant="outline" onClick={() => setAttachment(null)}>{copy.detach}</Button>}</div>
        {valid ? <><p role="status" className={stale ? "text-warning" : "text-accent"}>{stale ? copy.contextStale : copy.contextReady} · {attachment.revision.slice(0, 12)}</p><details><summary className="cursor-pointer">{copy.raw}</summary><pre className="workspace-scrollbar mt-3 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md bg-subtle p-3 text-xs">{JSON.stringify({ context: attachment.context, evidence: attachment.evidence }, null, 2)}</pre></details></> : <p className="text-muted-foreground">{copy.noContext}</p>}
        <p className="text-xs text-muted-foreground">{copy.budget} · {taskAgentBudget} bytes{valid ? ` · ${new TextEncoder().encode(taskAgentMessage("", attachment)).length} bytes` : ""}</p>
        {valid && attachment.context.sections.some(s => s.content === undefined) && <p className="text-sm text-warning">{language === "zh" ? "部分正文仅有版本引用；请在任务上下文页按需读取后补充。" : "Some sections only contain revision references; read them in Task Context before supplying them."}</p>}
        {error && <p role="alert" className="text-danger">{error}</p>}
      </div>
    </Dialog>}
  </>;
}
