import { ChevronDown, ChevronRight, Copy, FlaskConical, Sparkles, Star } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AsyncStatus, ReviewSessionInsight, SessionTurn, TurnEvent } from "../../types/contracts";
import { buildTurnEventGroups, turnEventGroupTitle } from "./turnEventModel";
import { scopedCleanup, scopedCommitCounts, scopedRisk } from "./turnScopeModel";
import { riskLabelText, riskTone } from "./workspaceSelectors";
import type { V2Data } from "./v2Model";

const insightSectionPreferenceKey = "adw.insight.expandedSections";
const defaultInsightSections: Record<string, boolean> = {
  summary: true,
  keyChanges: true,
  impact: true,
  risk: true,
  tests: true,
  commit: true,
  prompt: false,
  cleanup: false,
};

interface InsightRailProps {
  data: V2Data;
  insight?: ReviewSessionInsight;
  insightError?: string | null;
  insightStatus?: AsyncStatus;
  scopeLabel?: string;
  scopePaths?: string[] | null;
  selectedTurn?: SessionTurn | null;
  text: V2Copy;
  onAnalyzeCleanup: () => void;
  onGenerateSummary: () => void;
  onPreview: (message: string) => void;
  onSaveTurnEventToContext?: (turn: SessionTurn, event: TurnEvent, eventIndex: number) => void;
  onSuggestCommit: () => void;
}

export function InsightRail(props: InsightRailProps) {
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(() => readExpandedSections());
  const risk = scopedRisk(props.data.reviewSession.riskAssessment, props.scopePaths);
  const cleanup = scopedCleanup(props.data.cleanup, props.scopePaths);
  const plan = props.data.reviewSession.commitPlan;
  const scopedPlan = scopedCommitCounts(plan, props.scopePaths);
  const summary = props.data.reviewSession.summary;
  const impact = props.data.reviewSession.riskAssessment.impactedAreas.length
    ? props.data.reviewSession.riskAssessment.impactedAreas
    : summary?.possibleImpact ?? [];
  const insightSummary = props.insight?.summary ? [props.insight.summary] : summary?.mainChanges ?? [];
  const keyChanges = props.insight?.keyChanges ?? summary?.mainChanges ?? [];
  const impactItems = props.insight?.impactAreas?.length ? props.insight.impactAreas : impact;
  const riskItems = props.insight?.risks ?? risk.reasons.map((item) => item.message);
  const tests = props.insight?.suggestedVerification ?? props.data.reviewSession.riskAssessment.suggestedVerification;
  const commitMessage = props.insight?.commitMessage ?? plan.message;
  const promptText = props.insight?.prompt ?? props.data.review.prompt;
  const promptTraceGroups = buildTurnEventGroups(props.selectedTurn ?? null);

  useEffect(() => {
    window.localStorage.setItem(insightSectionPreferenceKey, JSON.stringify(expandedSections));
  }, [expandedSections]);

  function toggleSection(sectionId: string) {
    setExpandedSections((current) => ({ ...current, [sectionId]: !(current[sectionId] ?? false) }));
  }

  return (
    <div className="workspace-scrollbar h-full overflow-auto p-4 text-xs">
      <div className="mb-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold">{props.text.insight.title}</h2>
          <StatusBadge tone={riskTone(props.data.reviewSession.riskAssessment.level)}>{riskLabelText(props.data.reviewSession.riskAssessment.level, props.text)}</StatusBadge>
        </div>
        <div className="mt-3 rounded-lg border border-border bg-background p-2">
          <div className="mb-2 text-[11px] font-medium uppercase text-muted-foreground">{props.text.insight.scope}</div>
          <div className="flex flex-wrap gap-1.5">
            {scopeChips(props.text).map((chip) => (
              <span
                className={cn(
                  "rounded-md border px-2 py-1 text-[11px]",
                  props.scopeLabel?.toLowerCase().includes(chip.key)
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-border bg-subtle text-muted-foreground",
                )}
                key={chip.key}
              >
                {chip.label}
              </span>
            ))}
          </div>
          {props.scopeLabel ? <p className="mt-2 text-muted-foreground">{props.scopeLabel}</p> : null}
          <InsightLoadState error={props.insightError} status={props.insightStatus} text={props.text} />
        </div>
      </div>

      <div className="space-y-3">
        <InsightSection icon={<Sparkles className="h-4 w-4" />} open={expandedSections.summary} title={props.text.insight.aiSummary} onToggle={() => toggleSection("summary")}>
          {(insightSummary.length ? insightSummary : [props.text.empty.noSummary]).map((item) => <p className="leading-5 text-muted-foreground" key={item}>{item}</p>)}
          <Button className="mt-3" onClick={props.onGenerateSummary} size="sm" variant="outline">{props.text.actions.analyze}</Button>
        </InsightSection>

        <InsightSection open={expandedSections.keyChanges} title={props.text.insight.keyChanges} onToggle={() => toggleSection("keyChanges")}>
          {keyChanges.map((item) => <p className="leading-5 text-muted-foreground" key={item}>- {item}</p>)}
          {!keyChanges.length ? <p className="text-muted-foreground">{props.text.empty.noSummary}</p> : null}
        </InsightSection>

        <InsightSection open={expandedSections.impact} title={props.text.insight.impact} onToggle={() => toggleSection("impact")}>
          <div className="flex flex-wrap gap-1.5">
            {(impactItems.length ? impactItems : ["Workspace"]).map((item) => (
              <span className="rounded-md border border-border bg-subtle px-2 py-1 text-[11px] text-muted-foreground" key={item}>{item}</span>
            ))}
          </div>
        </InsightSection>

        <InsightSection open={expandedSections.risk} title={props.text.insight.risk} onToggle={() => toggleSection("risk")}>
          <div className="mb-2 flex items-center justify-between rounded-md border border-border bg-background px-2 py-1">
            <span>{risk.score}/100</span>
            <StatusBadge tone={riskTone(props.data.reviewSession.riskAssessment.level)}>{props.data.reviewSession.riskAssessment.level}</StatusBadge>
          </div>
          {riskItems.map((item) => <p className="leading-5 text-muted-foreground" key={item}>- {item}</p>)}
          {!riskItems.length ? <p className="text-muted-foreground">{props.text.insight.lowRisk}</p> : null}
        </InsightSection>

        <InsightSection icon={<FlaskConical className="h-4 w-4" />} open={expandedSections.tests} title={props.text.insight.tests} onToggle={() => toggleSection("tests")}>
          {tests.map((item) => <p className="leading-5 text-muted-foreground" key={item}>- {item}</p>)}
          {!tests.length ? <EmptyState title={props.text.workspace.state.noTests} /> : null}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button onClick={props.onAnalyzeCleanup} size="sm" variant="outline">{props.text.actions.analyze}</Button>
            <Button onClick={() => props.onPreview(props.text.review.previewOnly)} size="sm" variant="ghost">{props.text.actions.preview}</Button>
          </div>
        </InsightSection>

        <InsightSection open={expandedSections.commit} title={props.text.insight.commit} onToggle={() => toggleSection("commit")}>
          <div className="rounded-md border border-border bg-background p-2 font-mono text-xs text-foreground">
            {commitMessage || props.text.empty.noCommit}
          </div>
          <p className="mt-2 text-muted-foreground">
            {scopedPlan.included} {props.text.commitRail.included} / {scopedPlan.excluded} {props.text.commitRail.excluded}
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button onClick={props.onSuggestCommit} size="sm" variant="outline">{props.text.actions.suggest}</Button>
            <Button onClick={() => copyText(commitMessage, props.onPreview, props.text)} size="sm" variant="ghost">
              <Copy className="h-3.5 w-3.5" />
              {props.text.review.copy}
            </Button>
          </div>
        </InsightSection>

        <InsightSection open={expandedSections.prompt} title={props.text.review.prompt} onToggle={() => toggleSection("prompt")}>
          {promptTraceGroups.length ? (
            <div className="space-y-2">
              {promptTraceGroups.map((group) => (
                <div className="rounded-md border border-border bg-background p-2" key={group.id}>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-medium">
                    <span className="text-foreground">{turnEventGroupTitle(group.id, props.text)}</span>
                    <span className="text-muted-foreground">{group.events.length}</span>
                  </div>
                  {group.events.slice(0, 2).map((event, index) => (
                    <div className="rounded border border-transparent py-1" key={`${group.id}-${index}-${event.summary}`}>
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] text-muted-foreground">{event.summary || event.title}</span>
                        {props.selectedTurn && props.onSaveTurnEventToContext ? (
                          <button
                            className="inline-flex h-6 shrink-0 items-center gap-1 rounded border border-border px-1.5 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground"
                            onClick={() => {
                              if (!props.selectedTurn) return;
                              props.onSaveTurnEventToContext?.(props.selectedTurn, event, index);
                            }}
                            type="button"
                          >
                            <Star className="h-3 w-3" />
                            {props.text.insight.save}
                          </button>
                        ) : null}
                      </div>
                      <p className="line-clamp-3 whitespace-pre-wrap leading-5 text-muted-foreground">
                        {event.excerpt}
                      </p>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <p className="whitespace-pre-wrap leading-5 text-muted-foreground">{promptText}</p>
          )}
          <div className="mt-3 rounded-md border border-border bg-background p-2 font-mono text-[11px] text-muted-foreground">
            {props.data.review.commands.map((command) => <div key={command}>{command}</div>)}
          </div>
        </InsightSection>

        {cleanup.length ? (
          <InsightSection open={expandedSections.cleanup} title={props.text.insight.cleanup} onToggle={() => toggleSection("cleanup")}>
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

function InsightLoadState({ error, status, text }: { error?: string | null; status?: AsyncStatus; text: V2Copy }) {
  if (status !== "loading" && !error) return null;
  if (error) {
    return (
      <div className="mt-2 rounded-md border border-danger/30 bg-danger/10 px-2 py-1 text-[11px] text-danger">
        {error}
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-1 rounded-md border border-accent/30 bg-accent/10 px-2 py-2 text-[11px] text-accent">
      <div>{text.insight.loadingScoped}</div>
      <div className="h-1.5 animate-pulse rounded bg-accent/20" />
      <div className="h-1.5 w-2/3 animate-pulse rounded bg-accent/20" />
    </div>
  );
}

function readExpandedSections() {
  try {
    const value = JSON.parse(window.localStorage.getItem(insightSectionPreferenceKey) ?? "null");
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return defaultInsightSections;
    }
    const stored = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(defaultInsightSections).map(([key, defaultValue]) => [key, typeof stored[key] === "boolean" ? stored[key] : defaultValue]),
    );
  } catch {
    return defaultInsightSections;
  }
}

async function copyText(value: string, onPreview: (message: string) => void, text: V2Copy) {
  if (!value) {
    onPreview(text.clipboard.nothing);
    return;
  }

  try {
    await window.navigator.clipboard.writeText(value);
    onPreview(text.clipboard.copied);
  } catch {
    onPreview(text.clipboard.unavailable);
  }
}

// Scope chips: `key` is the internal lowercase token used to match the active
// scope label (preserves the original `.replace("current ", "")` matching);
// `label` is the localized display text.
function scopeChips(text: V2Copy) {
  return [
    { key: "turn", label: text.insight.scopeCurrentTurn },
    { key: "session", label: text.insight.scopeCurrentSession },
    { key: "working tree", label: text.insight.scopeWorkingTree },
    { key: "file", label: text.insight.scopeCurrentFile },
  ];
}
