import { CirclePlus, MessageSquarePlus } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { useVisualCopy } from "../../lib/i18n/visualCopy";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import { useAgentWorkspace } from "./AgentWorkspaceProvider";
import { useDshControls } from "./DshToolbar";

export function AgentRail({ onAdd, text }: { onAdd(): void; text: V2Copy }) {
  const { state, actions } = useAgentWorkspace(), controls = useDshControls(), copy = useVisualCopy();
  const running = state.activeRun && ["pending", "running", "waiting"].includes(state.activeRun.status);
  return <div className="flex h-full min-h-0 flex-col bg-rail p-3">
    <div className="mb-4 flex items-center gap-1">
      <select aria-label={copy.selectAgent} className="h-9 min-w-0 flex-1 rounded-md border border-border bg-panel px-2 text-sm" value={state.activeBindingId ?? ""} onChange={e => void actions.selectBinding(e.target.value)}>
        {state.bindings.map(binding => <option key={binding.id} value={binding.id}>{binding.displayName}</option>)}
      </select>
      <Button aria-label={text.agent.addAgent} title={text.agent.addAgent} onClick={onAdd} size="sm" variant="ghost"><CirclePlus className="h-4 w-4" /></Button>
    </div>
    <Button className="mb-5 w-full" disabled={Boolean(running) || !state.activeBindingId} onClick={controls.create}><MessageSquarePlus className="h-4 w-4" />{copy.newChat}</Button>
    <div className="mb-2 px-2 text-xs font-medium text-muted-foreground">{text.agent.conversations}</div>
    <ul className="workspace-scrollbar min-h-0 flex-1 space-y-1 overflow-auto">
      {state.conversations.map(conversation => <li key={conversation.id}><button data-conversation-id={conversation.id} aria-current={conversation.id === state.activeConversationId ? "true" : undefined} className={`w-full rounded-md border-l-2 px-3 py-3 text-left text-sm ${conversation.id === state.activeConversationId ? "border-accent bg-selected text-foreground" : "border-transparent text-muted-foreground hover:bg-muted"}`} onClick={() => void actions.selectConversation(conversation.id)}>
        <span className="block truncate" title={conversation.title}>{conversation.title}</span>
        {conversation.id === state.activeConversationId && state.dsh?.archived && <span className="mt-1 block text-xs text-muted-foreground">{copy.archived}</span>}
      </button></li>)}
    </ul>
  </div>;
}
