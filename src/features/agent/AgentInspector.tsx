import { Play, Square } from "lucide-react";
import { Button } from "../../components/ui/Button";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import { useVisualCopy } from "../../lib/i18n/visualCopy";
import { useAgentWorkspace } from "./AgentWorkspaceProvider";
import type { TaskAttachment } from "../tasks/taskAgentContext";
import type { TllWorkspaceState } from "../tasks/useTllWorkspace";

export function AgentInspector({ text, attachment, taskStore }: { text: V2Copy; attachment?: TaskAttachment | null; taskStore?: TllWorkspaceState }) {
  const { state, actions } = useAgentWorkspace(), copy = useVisualCopy();
  const binding = state.bindings.find(item => item.id === state.activeBindingId);
  const template = state.templates.find(item => item.id === binding?.templateId);
  const process = binding ? state.processes[binding.id] : undefined;
  const valid = attachment?.taskId === taskStore?.task?.meta.id && attachment?.conversationId === state.activeConversationId;
  const displayPath = (value: string) => value.replace(/^\\\\\\?\\/, "");
  return <div className="workspace-scrollbar h-full overflow-y-auto bg-panel p-4">
    <section className="space-y-3"><h2 className="text-sm font-semibold">{copy.context}</h2><p className="text-sm">{taskStore?.task?.meta.title ?? copy.repository}</p>
      <p className="text-xs text-muted-foreground">{valid && attachment ? copy.contextReady + " · " + attachment.revision.slice(0, 12) : copy.noContext}</p>
      {valid && attachment && <ul className="space-y-2 text-xs text-muted-foreground">{attachment.context.sections.map((section, index) => <li key={index} className="break-words border-l-2 border-border pl-3">{section.path}</li>)}</ul>}
    </section>
    <section className="mt-6 border-t border-border pt-4"><h3 className="mb-3 text-sm font-semibold">{copy.evidence}</h3>{valid && attachment?.evidence.length ? <ul className="space-y-2">{attachment.evidence.map(item => <li key={item.id} className="text-xs text-muted-foreground">{item.title}</li>)}</ul> : <p className="text-xs text-muted-foreground">—</p>}</section>
    {binding && <details className="mt-6 border-t border-border pt-4"><summary className="cursor-pointer text-sm font-medium">{copy.runtime}</summary><div className="mt-4 space-y-4">
      <p className="text-xs">{binding.displayName} · {template?.adapterKind ?? "unknown"}</p>
      <p className="text-xs text-muted-foreground">{template?.isSystem ? text.agent.processNotRequired : process?.status ?? "stopped"}</p>
      {!template?.isSystem && <Button size="sm" variant="outline" onClick={() => void (process && ["starting", "idle", "running", "waiting"].includes(process.status) ? actions.stopProcess(binding.id) : actions.startProcess(binding.id))}>{process && ["starting", "idle", "running", "waiting"].includes(process.status) ? <><Square className="h-3.5 w-3.5" />{text.agent.stopProcess}</> : <><Play className="h-3.5 w-3.5" />{text.agent.startProcess}</>}</Button>}
      <dl className="space-y-3 text-xs"><div><dt className="text-muted-foreground">{copy.directory}</dt><dd className="mt-1 break-all font-mono">{displayPath(binding.workingDirectory)}</dd></div><div><dt className="text-muted-foreground">{copy.permissions}</dt><dd className="mt-1 break-words">{binding.permissions.join(", ") || "—"}</dd></div></dl>
      <ol className="space-y-3">{state.runs.slice(0, 8).map(run => <li key={run.id} className="border-t border-border pt-3"><p className="text-xs font-medium">{copy[run.status]}</p><p className="mt-1 break-all font-mono text-xs text-muted-foreground">{run.id}</p></li>)}</ol>
    </div></details>}
  </div>;
}
