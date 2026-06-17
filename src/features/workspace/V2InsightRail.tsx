import { ChevronDown, ChevronRight, Copy, FlaskConical, Sparkles } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import { scopedCleanup, scopedCommitCounts, scopedRisk } from "./turnScopeModel";
import { riskTone } from "./workspaceSelectors";
import type { V2Data } from "./v2Model";

interface InsightRailProps {
  data: V2Data;
  scopeLabel?: string;
  scopePaths?: string[] | null;
  text: V2Copy;
  onAnalyzeCleanup: () => void;
  onGenerateSummary: () => void;
  onPreview: (message: string) => void;
  onSuggestCommit: () => void;
}

export function InsightRail(props: InsightRailProps) {
  const [promptOpen, setPromptOpen] = useState(false);
  const risk = scopedRisk(props.data.reviewSession.riskAssessment, props.scopePaths);
  const cleanup = scopedCleanup(props.data.cleanup, props.scopePaths);
  const plan = props.data.reviewSession.commitPlan;
  const scopedPlan = scopedCommitCounts(plan, props.scopePaths);
  const summary = props.data.reviewSession.summary;
  const impact = props.data.reviewSession.riskAssessment.impactedAreas.length
    ? props.data.reviewSession.riskAssessment.impactedAreas
    : summary?.possibleImpact ?? [];

  return (
    <div className="workspace-scrollbar h-full overflow-auto p-4 text-xs">
      <div className="mb-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{props.text.insight.title}</h2>
          <StatusBadge tone={riskTone(props.data.reviewSession.riskAssessment.level)}>{props.data.riskLabel}</StatusBadge>
        </div>
        <div className="mt-3 rounded-lg border border-border bg-background p-2">
          <div className="mb-2 text-[11px] font-medium uppercase text-muted-foreground">Scope</div>
          <div className="flex flex-wrap gap-1.5">
            {["Current Turn", "Current Session", "Working Tree", "Current File"].map((scope) => (
              <span
                className={cn(
                  "rounded-md border px-2 py-1 text-[11px]",
                  props.scopeLabel?.toLowerCase().includes(scope.toLowerCase().replace("current ", ""))
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-border bg-subtle text-muted-foreground",
                )}
                key={scope}
              >
                {scope}
              </span>
            ))}
          </div>
          {props.scopeLabel ? <p className="mt-2 text-muted-foreground">{props.scopeLabel}</p> : null}
        </div>
      </div>

      <div className="space-y-3">
        <InsightSection defaultOpen icon={<Sparkles className="h-4 w-4" />} title={props.text.insight.aiSummary}>
          {(summary?.mainChanges.length ? summary.mainChanges : [props.text.empty.noSummary]).map((item) => <p className="leading-5 text-muted-foreground" key={item}>{item}</p>)}
          <Button className="mt-3" onClick={props.onGenerateSummary} size="sm" variant="outline">{props.text.actions.analyze}</Button>
        </InsightSection>

        <InsightSection defaultOpen title={props.text.insight.keyChanges}>
          {(summary?.mainChanges ?? []).map((item) => <p className="leading-5 text-muted-foreground" key={item}>- {item}</p>)}
          {!summary?.mainChanges.length ? <p className="text-muted-foreground">{props.text.empty.noSummary}</p> : null}
        </InsightSection>

        <InsightSection defaultOpen title={props.text.insight.impact}>
          <div className="flex flex-wrap gap-1.5">
            {(impact.length ? impact : ["Workspace"]).map((item) => (
              <span className="rounded-md border border-border bg-subtle px-2 py-1 text-[11px] text-muted-foreground" key={item}>{item}</span>
            ))}
          </div>
        </InsightSection>

        <InsightSection defaultOpen title={props.text.insight.risk}>
          <div className="mb-2 flex items-center justify-between rounded-md border border-border bg-background px-2 py-1">
            <span>{risk.score}/100</span>
            <StatusBadge tone={riskTone(props.data.reviewSession.riskAssessment.level)}>{props.data.reviewSession.riskAssessment.level}</StatusBadge>
          </div>
          {risk.reasons.map((item) => <p className="leading-5 text-muted-foreground" key={`${item.type}-${item.message}`}>- {item.message}</p>)}
          {!risk.reasons.length ? <p className="text-muted-foreground">{props.text.insight.lowRisk}</p> : null}
        </InsightSection>

        <InsightSection defaultOpen icon={<FlaskConical className="h-4 w-4" />} title={props.text.insight.tests}>
          {props.data.reviewSession.riskAssessment.suggestedVerification.map((item) => <p className="leading-5 text-muted-foreground" key={item}>- {item}</p>)}
          {!props.data.reviewSession.riskAssessment.suggestedVerification.length ? <EmptyState title={props.text.workspace.state.noTests} /> : null}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button onClick={props.onAnalyzeCleanup} size="sm" variant="outline">{props.text.actions.analyze}</Button>
            <Button onClick={() => props.onPreview(props.text.review.previewOnly)} size="sm" variant="ghost">{props.text.actions.preview}</Button>
          </div>
        </InsightSection>

        <InsightSection defaultOpen title={props.text.insight.commit}>
          <div className="rounded-md border border-border bg-background p-2 font-mono text-xs text-foreground">
            {plan.message || props.text.empty.noCommit}
          </div>
          <p className="mt-2 text-muted-foreground">
            {scopedPlan.included} {props.text.commitRail.included} / {scopedPlan.excluded} {props.text.commitRail.excluded}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button onClick={props.onSuggestCommit} size="sm" variant="outline">{props.text.actions.suggest}</Button>
            <Button onClick={() => copyText(plan.message, props.onPreview)} size="sm" variant="ghost">
              <Copy className="h-3.5 w-3.5" />
              {props.text.review.copy}
            </Button>
          </div>
        </InsightSection>

        <InsightSection open={promptOpen} title={props.text.review.prompt} onToggle={() => setPromptOpen(!promptOpen)}>
          <p className="whitespace-pre-wrap leading-5 text-muted-foreground">{props.data.review.prompt}</p>
          <div className="mt-3 rounded-md border border-border bg-background p-2 font-mono text-[11px] text-muted-foreground">
            {props.data.review.commands.map((command) => <div key={command}>{command}</div>)}
          </div>
        </InsightSection>

        {cleanup.length ? (
          <InsightSection title={props.text.insight.cleanup}>
            {cleanup.slice(0, 4).map((item) => (
              <div className="rounded-md border border-border bg-background p-2" key={item.path}>
                <div className="truncate font-mono text-foreground">{item.path}</div>
                <div className="mt-1 text-muted-foreground">{item.action}: {item.reason}</div>
              </div>
            ))}
          </InsightSection>
        ) : null}
      </div>
    </div>
  );
}

function InsightSection({
  children,
  defaultOpen = false,
  icon,
  onToggle,
  open,
  title,
}: {
  children: ReactNode;
  defaultOpen?: boolean;
  icon?: ReactNode;
  onToggle?: () => void;
  open?: boolean;
  title: string;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const isOpen = open ?? internalOpen;
  const toggle = onToggle ?? (() => setInternalOpen((current) => !current));

  return (
    <section className="rounded-lg border border-border bg-background">
      <button className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left" onClick={toggle} type="button">
        <span className="inline-flex min-w-0 items-center gap-2 text-sm font-semibold">
          {icon}
          <span className="truncate">{title}</span>
        </span>
        {isOpen ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
      </button>
      {isOpen ? <div className="space-y-2 border-t border-border px-3 py-3">{children}</div> : null}
    </section>
  );
}

async function copyText(value: string, onPreview: (message: string) => void) {
  if (!value) {
    onPreview("Nothing to copy");
    return;
  }

  try {
    await window.navigator.clipboard.writeText(value);
    onPreview("Copied");
  } catch {
    onPreview("Clipboard is unavailable in this runtime");
  }
}
