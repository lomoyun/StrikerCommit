import { useEffect, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import { WorkbenchPanels } from "../../components/layout/WorkbenchPanels";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import { useVisualCopy } from "../../lib/i18n/visualCopy";
import { AgentInspector } from "./AgentInspector";
import { AgentRail } from "./AgentRail";
import { AgentTemplateDialog } from "./AgentTemplateDialog";
import { AgentWorkspaceProvider, useAgentWorkspace } from "./AgentWorkspaceProvider";
import { ConversationPane } from "./ConversationPane";
import type { Language } from "../../lib/i18n/copy";
import type { ContextPackItem } from "../workspace/contextPackModel";
import type { TllWorkspaceState } from "../tasks/useTllWorkspace";
import { TaskAgentAttachment } from "../tasks/TaskAgentAttachment";
import { taskAgentMessage, type TaskAttachment } from "../tasks/taskAgentContext";
import { tllRequest } from "../../lib/tauri/tll";
import { DshToolbar, DshControlsProvider } from "./DshToolbar";

const lastConversations = new Map<string, string>();
const windowAttachments = new Map<string, TaskAttachment>();
export function AgentWorkspace({ repositoryPath, text, taskStore, language = "zh", reviewEvidence = [], initialConversationId, reviewSessionId, turnId }: {
  repositoryPath: string; text: V2Copy; taskStore?: TllWorkspaceState; language?: Language;
  reviewEvidence?: ContextPackItem[]; initialConversationId?: string; reviewSessionId?: string; turnId?: string;
}) {
  const [attachment, setAttachmentState] = useState<TaskAttachment | null>(() => windowAttachments.get(repositoryPath) ?? null);
  function setAttachment(value: TaskAttachment | null) { if (value) windowAttachments.set(repositoryPath, value); else windowAttachments.delete(repositoryPath); setAttachmentState(value); }
  const [restoredConversation] = useState(() => initialConversationId ?? lastConversations.get(repositoryPath));
  async function prepareMessage(message: string, conversationId: string) {
    if (!attachment) return message;
    if (!taskStore?.task || attachment.taskId !== taskStore.task.meta.id || attachment.conversationId !== conversationId) throw new Error(language === "zh" ? "任务或对话已变化，请重新预览上下文，或停止附带。" : "Task or conversation changed. Preview the context again, or stop including it.");
    const current = await tllRequest(repositoryPath, "context", { id: attachment.taskId, budget: 16384 }, true);
    if (JSON.stringify(current) !== JSON.stringify(attachment.context)) throw new Error(language === "zh" ? "任务上下文已变化，请预览更新后的版本。" : "Task context changed. Preview the updated context before sending.");
    return taskAgentMessage(message, attachment);
  }
  return <AgentWorkspaceProvider key={repositoryPath} repositoryPath={repositoryPath} prepareMessage={prepareMessage} initialConversationId={initialConversationId ?? restoredConversation} reviewSessionId={reviewSessionId} turnId={turnId}>
    <DshControlsProvider><AgentWorkspaceShell text={text} repositoryPath={repositoryPath} attachment={attachment} taskStore={taskStore}
      contextControl={taskStore && <TaskAgentAttachment store={taskStore} language={language} evidence={reviewEvidence} attachment={attachment} setAttachment={setAttachment} />} /></DshControlsProvider>
  </AgentWorkspaceProvider>;
}
function AgentWorkspaceShell({ text, repositoryPath, contextControl, attachment, taskStore }: { text: V2Copy; repositoryPath: string; contextControl?: ReactNode; attachment: TaskAttachment | null; taskStore?: TllWorkspaceState }) {
  const { state, actions } = useAgentWorkspace(), copy = useVisualCopy();
  const [dialogOpen, setDialogOpen] = useState(false);
  useEffect(() => { if (state.activeConversationId) lastConversations.set(repositoryPath, state.activeConversationId); }, [repositoryPath, state.activeConversationId]);
  if (state.status === "loading" && !state.bindings.length) return <WorkspaceMessage message={text.workspace.entry.loadingDescription} />;
  if (state.status === "error" && !state.bindings.length) return <WorkspaceMessage message={state.error ?? text.agent.error}><Button onClick={() => void actions.reload()}>{text.agent.retry}</Button></WorkspaceMessage>;
  return <>
    <WorkbenchPanels storageKey="adw.visual.agent" left={<AgentRail onAdd={() => setDialogOpen(true)} text={text} />} right={<AgentInspector text={text} attachment={attachment} taskStore={taskStore} />}
      toolbar={<><h2 className="min-w-0 flex-1 truncate text-sm font-semibold" title={state.detail?.conversation.title}>{state.detail?.conversation.title ?? copy.chat}</h2><DshToolbar /></>}>
      <ConversationPane key={state.activeConversationId ?? "empty"} text={text} contextControl={contextControl} />
    </WorkbenchPanels>
    {dialogOpen && <AgentTemplateDialog onClose={() => setDialogOpen(false)} text={text} />}
  </>;
}
function WorkspaceMessage({ children, message }: { children?: ReactNode; message: string }) {
  return <div className="grid h-full place-items-center bg-background p-6"><div className="flex max-w-md flex-col items-center gap-3 text-center"><p className="text-sm text-muted-foreground">{message}</p>{children}</div></div>;
}
