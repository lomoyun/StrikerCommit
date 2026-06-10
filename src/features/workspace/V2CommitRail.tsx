import { Check, ChevronDown } from "lucide-react";
import { Button } from "../../components/ui/Button";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { V2Data } from "./v2Model";

export function CommitRail({
  data,
  text,
  onPreview,
  onSuggestCommit,
}: {
  data: V2Data;
  text: V2Copy;
  onPreview: (message: string) => void;
  onSuggestCommit: () => void;
}) {
  const plan = data.reviewSession.commitPlan;
  const confidence = Math.round(plan.confidence * 100);
  const body = plan.body ?? plan.splitSuggestions.map((item) => `- ${item}`).join("\n");
  const cleanupBlocked = data.reviewSession.status === "cleanup_needed";

  return (
    <aside className="min-w-0 overflow-auto border-l border-border bg-panel p-4 text-xs">
      <h2 className="mb-4 text-sm font-semibold">{text.commitRail.title}</h2>
      <Field label={text.commitRail.type} value={plan.type} />
      <Field label={text.commitRail.scope} value={plan.scope ?? "session"} />
      <TextArea label={text.commitRail.message} value={plan.message} />
      <TextArea label={text.commitRail.description} value={body} />
      <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-background p-2 text-muted-foreground">
        <span>{plan.recommendedFiles.length} {text.commitRail.included}</span>
        <span>{plan.excludedFiles.length} {text.commitRail.excluded}</span>
      </div>
      <div className={cleanupBlocked ? "mt-3 rounded-md border border-amber-500/40 bg-amber-500/10 p-2 text-amber-300" : "mt-3 rounded-md border border-accent/40 bg-accent/10 p-2 text-accent"}>
        {cleanupBlocked ? text.commitRail.blocked : text.commitRail.ready}
      </div>
      <div className="mt-4">
        <div className="mb-2 flex items-end justify-between">
          <span className="font-medium">{text.insight.score}</span>
          <span>
            <span className="text-2xl font-semibold text-accent">{confidence}</span>
            <span className="text-muted-foreground">/100</span>
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-muted">
          <div className="h-1.5 rounded-full bg-accent" style={{ width: `${confidence}%` }} />
        </div>
      </div>
      <div className="mt-4 space-y-2 text-muted-foreground">
        {plan.checklist.map((item) => (
          <div className="flex items-center justify-between gap-2" key={item.label}>
            <span className="inline-flex min-w-0 items-center gap-2">
              <span className="flex h-3.5 w-3.5 items-center justify-center rounded-sm border border-border">
                <Check className={item.status === "passed" ? "h-3 w-3 text-accent" : "h-3 w-3 text-amber-400"} />
              </span>
              <span className="truncate">{item.label}</span>
            </span>
            <Check className={item.status === "passed" ? "h-3.5 w-3.5 text-accent" : "h-3.5 w-3.5 text-amber-400"} />
          </div>
        ))}
      </div>
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button onClick={() => onPreview(text.danger.commit)} size="sm">
          {text.commitRail.apply}
        </Button>
        <Button onClick={onSuggestCommit} size="sm" variant="outline">
          {text.commitRail.edit}
        </Button>
      </div>
    </aside>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1.5 block text-muted-foreground">{label}</span>
      <span className="flex h-9 items-center justify-between rounded-md border border-border bg-background px-3">
        {value}
        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
      </span>
    </label>
  );
}

function TextArea({ label, value }: { label: string; value: string }) {
  return (
    <label className="mb-3 block">
      <span className="mb-1.5 block text-muted-foreground">{label}</span>
      <textarea className="min-h-14 w-full resize-none rounded-md border border-border bg-background p-2 outline-none focus:ring-2 focus:ring-accent" readOnly value={value} />
    </label>
  );
}
