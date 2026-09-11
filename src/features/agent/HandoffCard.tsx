import { ArrowRight, Check, X } from "lucide-react";

import { Button } from "../../components/ui/Button";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AgentHandoff } from "../../types/agentWorkspace";
import { useAgentWorkspace } from "./AgentWorkspaceProvider";

export function HandoffCard({
  handoff,
  text,
}: {
  handoff: AgentHandoff;
  text: V2Copy;
}) {
  const { state, actions } = useAgentWorkspace();
  const target = state.bindings.find((item) => item.id === handoff.targetBindingId);
  const actionable = handoff.status === "proposed";

  return (
    <article className="rounded-md border border-amber/40 bg-amber/5 p-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
        <ArrowRight className="h-3.5 w-3.5 text-amber" />
        <span>{text.agent.handoffs}</span>
        <span className="ml-auto rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
          {handoff.status}
        </span>
      </div>
      <p className="mt-2 text-sm text-foreground">{handoff.task}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {text.agent.recipient}: {target?.displayName ?? handoff.targetBindingId}
      </p>
      {actionable ? (
        <div className="mt-3 flex gap-2">
          <Button onClick={() => void actions.confirmHandoff(handoff.id)} size="sm">
            <Check className="h-3.5 w-3.5" />
            {text.agent.confirmHandoff}
          </Button>
          <Button
            onClick={() => void actions.rejectHandoff(handoff.id)}
            size="sm"
            variant="outline"
          >
            <X className="h-3.5 w-3.5" />
            {text.agent.rejectHandoff}
          </Button>
        </div>
      ) : handoff.status === "completed" ? (
        <div className="mt-3">
          <Button onClick={() => void actions.adoptHandoff(handoff.id)} size="sm" variant="outline">
            <Check className="h-3.5 w-3.5" />
            {text.agent.adoptResult}
          </Button>
        </div>
      ) : null}
    </article>
  );
}
