import { ArrowUp, ArrowDown, Route, Square, MessageSquare } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { MarkdownReader, CopyTextButton } from "../../components/ui/MarkdownReader";
import { useVisualCopy } from "../../lib/i18n/visualCopy";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AgentMessageRecord } from "../../types/agentWorkspace";
import { useAgentWorkspace } from "./AgentWorkspaceProvider";
import { HandoffCard } from "./HandoffCard";
import { DshUsageText, DshModelPicker, useDshControls } from "./DshToolbar";
import type { DshUsage } from "../../types/dsh";
import { chatDraftKey, readChatDraft, writeChatDraft, shouldSendOnEnter } from "./chatDrafts";

export function ConversationPane({ text, contextControl }: { text: V2Copy; contextControl?: ReactNode }) {
  const { state, actions } = useAgentWorkspace(), controls = useDshControls(), copy = useVisualCopy();
  const draftKey = chatDraftKey(state.detail?.conversation.repositoryPath ?? "", state.activeConversationId ?? "");
  const [draft, setDraftState] = useState(() => readChatDraft(draftKey)), [sending, setSending] = useState(false);
  const [routeOpen, setRouteOpen] = useState(false), [routeTarget, setRouteTarget] = useState(""), [routeTask, setRouteTask] = useState("");
  const [showLatest, setShowLatest] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null), inputRef = useRef<HTMLTextAreaElement>(null), pinned = useRef(true), composing = useRef(false);
  const running = Boolean(state.activeRun && ["pending", "running", "waiting"].includes(state.activeRun.status));
  const binding = state.bindings.find(item => item.id === state.activeBindingId);
  const isDsh = binding?.templateId === "agent-template-dsh-lite";
  const latestRun = state.activeRun ?? state.runs[0];
  const status = latestRun?.status;
  const failureMessage = state.error ?? (status === "failed" ? latestRun?.resultSummary : undefined);
  const statusLabel = status === "pending" ? copy.pending : status === "running" ? copy.running : status === "waiting" ? copy.waiting : status === "completed" ? copy.completed : status === "failed" ? copy.failed : status === "canceled" ? copy.canceled : status === "interrupted" ? copy.interrupted : copy.idle;
  function setDraft(value: string) { writeChatDraft(draftKey, value); setDraftState(value); }
  useEffect(() => {
    const node = scrollRef.current;
    if (node && pinned.current) node.scrollTop = node.scrollHeight;
    else if (node) setShowLatest(true);
  }, [state.detail?.messages, state.streamingText, state.handoffs]);
  useEffect(() => { if (inputRef.current) { inputRef.current.style.height = "auto"; inputRef.current.style.height = Math.min(208, Math.max(88, inputRef.current.scrollHeight)) + "px"; } }, [draft]);
  function submit() {
    const message = draft.trim();
    if (!message || running || sending || state.dsh?.readOnlyReason) return;
    pinned.current = true; setShowLatest(false); setSending(true);
    void actions.send(message).then(sent => { if (sent && readChatDraft(draftKey).trim() === message) { writeChatDraft(draftKey, ""); setDraftState(""); } }).finally(() => setSending(false));
  }
  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (shouldSendOnEnter(event.key, event.shiftKey, composing.current || event.nativeEvent.isComposing, event.keyCode)) { event.preventDefault(); submit(); }
  }
  function submitRoute() {
    if (!routeTarget || !routeTask.trim()) return;
    void actions.proposeHandoff(routeTarget, routeTask); setRouteTask(""); setRouteOpen(false);
  }
  if (!state.detail) return <main className="grid h-full min-h-0 place-items-center bg-background p-6"><div className="flex max-w-md flex-col items-center gap-4 text-center">
    <MessageSquare className="h-8 w-8 text-muted-foreground" /><p role={state.error ? "alert" : undefined} className="text-sm text-muted-foreground">{state.error ?? (isDsh ? copy.modelEmpty : text.agent.noSelection)}</p>
    <Button disabled={!state.activeBindingId} onClick={controls.create}>{copy.newChat}</Button>
    {isDsh && <Button variant="outline" onClick={() => controls.open("models")}>{copy.models}</Button>}
    <Button variant="outline" onClick={() => void actions.reload()}>{text.agent.retry}</Button>
  </div></main>;
  return <main className="relative flex h-full min-h-0 min-w-0 flex-col bg-background">
    <div className="workspace-scrollbar min-h-0 flex-1 overflow-y-auto" ref={scrollRef} data-testid="conversation-scroll" onScroll={() => {
      const node = scrollRef.current; if (!node) return;
      pinned.current = node.scrollHeight - node.clientHeight - node.scrollTop < 80; setShowLatest(!pinned.current);
    }}>
      <div className="mx-auto flex min-h-full w-full max-w-[840px] flex-col px-5 py-6 md:px-8">
        {!state.detail.messages.length && !state.streamingText ? <div className="flex flex-1 flex-col justify-center gap-3 py-12"><MessageSquare className="h-7 w-7 text-accent" /><h3 className="text-[22px] font-semibold leading-[30px]">{copy.chatEmpty}</h3><p className="max-w-lg text-[15px] leading-[26px] text-muted-foreground">{copy.chatHint}</p></div>
          : <ol className="space-y-7">{state.detail.messages.filter(message => message.content.trim()).map(message => <MessageBubble key={message.id} message={message} usage={state.dsh?.messages.find(item => `dsh:${item.id}` === message.id)?.usage ?? undefined} />)}
            {state.streamingText && <MessageBubble message={{ id: "streaming", conversationId: state.detail.conversation.id, role: "assistant", kind: "text", content: state.streamingText, sequence: Number.MAX_SAFE_INTEGER, createdAt: "" }} streaming={running} />}
          </ol>}
        {state.handoffs.map(handoff => <HandoffCard handoff={handoff} key={handoff.id} text={text} />)}
        {failureMessage && <div role="alert" className="mt-4 space-y-3 rounded-md border border-danger/30 bg-danger-soft p-3 text-sm text-danger"><p className="whitespace-pre-wrap break-words">{failureMessage}</p><Button size="sm" variant="outline" onClick={() => void actions.reload()}>{text.agent.retry}</Button></div>}
      </div>
    </div>
    <footer className="shrink-0 px-4 pb-4 pt-2 md:px-6">
      <div className="mx-auto max-w-[840px]">
        <div className="mb-2 flex min-h-6 items-center justify-between gap-2 px-1">
          <span role="status" className={`text-xs ${status === "failed" ? "text-danger" : running ? "text-accent" : "text-muted-foreground"}`}>{statusLabel}</span>
          {showLatest && <Button size="sm" variant="outline" onClick={() => { pinned.current = true; setShowLatest(false); if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }}><ArrowDown className="h-3.5 w-3.5" />{copy.latest}</Button>}
        </div>
        {state.dsh?.readOnlyReason && <p className="mb-2 text-xs text-warning">{state.dsh.readOnlyReason}</p>}
        <div className="rounded-lg border border-border bg-panel focus-within:border-accent">
          <textarea ref={inputRef} aria-label={text.agent.placeholder} className="workspace-scrollbar block min-h-[88px] w-full resize-none rounded-t-lg bg-transparent px-4 py-3 text-[15px] leading-[26px] outline-none focus-visible:!outline-none" disabled={Boolean(state.dsh?.readOnlyReason)} onChange={e => setDraft(e.target.value)} onKeyDown={handleKeyDown} onCompositionStart={() => { composing.current = true; }} onCompositionEnd={() => { composing.current = false; }} placeholder={text.agent.placeholder} rows={3} value={draft} />
          <div className="flex flex-wrap items-center gap-1 px-2 pb-2">
            {contextControl}<DshModelPicker />
            {state.bindings.length > 1 && <Button size="sm" variant="ghost" onClick={() => setRouteOpen(true)} title={text.agent.routeTask}><Route className="h-3.5 w-3.5" /><span className="hidden sm:inline">{text.agent.routeTask}</span></Button>}
            <div className="ml-auto">{running ? <Button onClick={() => void actions.stopRun()} variant="outline"><Square className="h-3.5 w-3.5" />{text.agent.stop}</Button> : <Button disabled={!draft.trim() || sending || Boolean(state.dsh?.readOnlyReason)} onClick={submit}><ArrowUp className="h-4 w-4" />{text.agent.send}</Button>}</div>
          </div>
        </div>
      </div>
    </footer>
    {routeOpen && <Dialog title={text.agent.routeTask} onClose={() => setRouteOpen(false)}><RouteComposer task={routeTask} target={routeTarget} text={text} onSubmit={submitRoute} onTargetChange={setRouteTarget} onTaskChange={setRouteTask} /></Dialog>}
  </main>;
}
export function MessageBubble({ message, streaming = false, usage }: { message: AgentMessageRecord; streaming?: boolean; usage?: DshUsage }) {
  const copy = useVisualCopy(), user = message.role === "user";
  const contextEnd = user && message.content.startsWith("Selected task context and explicitly selected review evidence") ? message.content.lastIndexOf("\n\nUser request:\n") : -1;
  const content = contextEnd >= 0 ? message.content.slice(contextEnd + "\n\nUser request:\n".length) : message.content;
  return <li className={user ? "flex justify-end" : "min-w-0"}>
    <article className={user ? "max-w-[92%] rounded-lg bg-muted px-4 py-3" : "min-w-0 py-1"}>
      {contextEnd >= 0 && <details className="mb-3 text-xs text-muted-foreground"><summary className="cursor-pointer">{copy.context}</summary><pre className="workspace-scrollbar mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-words">{message.content.slice(0, contextEnd)}</pre></details>}
      {user ? <p className="whitespace-pre-wrap break-words text-[15px] leading-[26px]">{content}</p> : <MarkdownReader content={content} />}
      <div className="mt-2 flex flex-wrap items-center gap-2"><CopyTextButton text={message.content} />{usage && <DshUsageText usage={usage} />}{streaming && <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />}</div>
    </article>
  </li>;
}
function RouteComposer({
  onSubmit,
  onTargetChange,
  onTaskChange,
  target,
  task,
  text,
}: {
  onSubmit(): void;
  onTargetChange(value: string): void;
  onTaskChange(value: string): void;
  target: string;
  task: string;
  text: V2Copy;
}) {
  const { state } = useAgentWorkspace();
  const targets = state.bindings.filter((item) => item.id !== state.activeBindingId);
  return (
    <section className="rounded-md border border-accent/40 bg-panel p-3">
      <div className="grid gap-2 sm:grid-cols-[180px_1fr_auto]">
        <select
          aria-label={text.agent.recipient}
          className="h-10 rounded-md border border-border bg-background px-2 text-sm"
          onChange={(event) => onTargetChange(event.target.value)}
          value={target}
        >
          <option value="">{text.agent.recipient}</option>
          {targets.map((binding) => (
            <option key={binding.id} value={binding.id}>{binding.displayName}</option>
          ))}
        </select>
        <input
          className="h-10 rounded-md border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-accent"
          onChange={(event) => onTaskChange(event.target.value)}
          placeholder={text.agent.routeTask}
          value={task}
        />
        <Button className="h-10" disabled={!target || !task.trim()} onClick={onSubmit}>
          {text.agent.routeTask}
        </Button>
      </div>
    </section>
  );
}
