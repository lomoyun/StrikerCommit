import { AlertTriangle, CheckCircle2, ChevronRight } from "lucide-react";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { BranchCycleDecisionModel, DecisionFinding } from "./branchCycleDecisionModel";

interface BranchCycleDecisionSummaryProps {
  decision: BranchCycleDecisionModel;
  text: V2Copy;
  onInspect: (finding: DecisionFinding) => void;
}

export function BranchCycleDecisionSummary({ decision, onInspect, text }: BranchCycleDecisionSummaryProps) {
  const copy = text.workspace.overview;
  return (
    <section className="mt-4 border-b border-border px-4 py-4" aria-label={copy.currentDecisions}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold">
            {decision.readiness === "ready"
              ? <CheckCircle2 className="h-4 w-4 text-success" />
              : <AlertTriangle className="h-4 w-4 text-warning" />}
            {copy.currentDecisions}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">{copy.decisionSummaryDesc}</p>
        </div>
        <span className={cn(
          "rounded-full border px-2.5 py-1 text-xs font-medium",
          decision.readiness === "ready"
            ? "border-success/30 bg-success/5 text-success"
            : "border-warning/30 bg-warning/5 text-warning",
        )}>
          {decision.readiness === "ready" ? copy.decisionsClear : copy.needsDecisions}
        </span>
      </div>
      {decision.topFindings.length ? (
        <div className="mt-3 grid gap-2 lg:grid-cols-3">
          {decision.topFindings.map((finding) => {
            const rule = copy.decisionRules[finding.ruleId];
            return (
              <button
                className="group min-h-20 rounded-md border-l-2 border-border bg-panel p-3 text-left transition-colors hover:border-accent hover:bg-selected focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                key={finding.id}
                onClick={() => onInspect(finding)}
                type="button"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className={cn("text-xs font-semibold uppercase tracking-wide", severityClass(finding.severity))}>
                    {finding.severity}
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-accent" />
                </span>
                <span className="mt-1.5 block text-sm font-semibold text-foreground">{rule.summary}</span>
                <span className="mt-1 block truncate font-mono text-xs text-muted-foreground">{finding.subject}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-3 rounded-lg border border-success/20 bg-success/5 px-3 py-2 text-xs text-success">{copy.decisionsClearDesc}</div>
      )}
    </section>
  );
}

function severityClass(severity: DecisionFinding["severity"]) {
  if (severity === "critical") return "text-danger";
  if (severity === "high") return "text-warning";
  if (severity === "medium") return "text-accent";
  return "text-muted-foreground";
}
