import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { V2Data } from "./v2Model";

type InsightTab = "summary" | "cleanup" | "risk" | "commit";

interface InsightRailProps {
  data: V2Data;
  text: V2Copy;
  onAnalyzeCleanup: () => void;
  onGenerateSummary: () => void;
  onPreview: (message: string) => void;
  onSuggestCommit: () => void;
}

const tabs: InsightTab[] = ["summary", "cleanup", "risk", "commit"];

export function InsightRail(props: InsightRailProps) {
  const [activeTab, setActiveTab] = useState<InsightTab>("summary");

  return (
    <aside className="min-w-0 overflow-auto border-l border-border bg-panel p-4 text-xs">
      <h2 className="mb-3 text-sm font-semibold">{props.text.insight.title}</h2>
      <div className="mb-4 flex border-b border-border">
        {tabs.map((tab) => (
          <button
            className={cn("h-8 border-b px-2 text-muted-foreground", activeTab === tab ? "border-accent text-foreground" : "border-transparent")}
            key={tab}
            onClick={() => setActiveTab(tab)}
            type="button"
          >
            {props.text.insight[tab]}
          </button>
        ))}
      </div>
      {activeTab === "summary" ? <SummaryTab {...props} /> : null}
      {activeTab === "cleanup" ? <CleanupTab {...props} /> : null}
      {activeTab === "risk" ? <RiskTab {...props} /> : null}
      {activeTab === "commit" ? <CommitTab {...props} /> : null}
    </aside>
  );
}

function SummaryTab({ data, text, onGenerateSummary }: InsightRailProps) {
  const summary = data.reviewSession.summary;
  return (
    <div className="space-y-5">
      <Section title={text.insight.aiSummary}>
        {(summary?.mainChanges ?? [text.empty.noSummary]).map((item) => <p className="leading-5" key={item}>{item}</p>)}
      </Section>
      <Section title={text.insight.keyChanges}>
        {(summary?.mainChanges ?? []).map((item) => <p key={item}>- {item}</p>)}
        {!summary?.mainChanges.length ? <p>{text.empty.noSummary}</p> : null}
      </Section>
      <Section title={text.insight.impact}>
        <div className="flex flex-wrap gap-1.5">
          {(data.reviewSession.riskAssessment.impactedAreas.length ? data.reviewSession.riskAssessment.impactedAreas : summary?.possibleImpact ?? ["Task Detail API"]).map((item) => (
            <span className="rounded-full bg-accent/15 px-2 py-1 text-[11px] text-accent" key={item}>{item}</span>
          ))}
        </div>
      </Section>
      <Section title={text.insight.tests}>
        {data.reviewSession.riskAssessment.suggestedVerification.map((item) => <p key={item}>{item}</p>)}
      </Section>
      <Button onClick={onGenerateSummary} size="sm" variant="outline">{text.actions.analyze}</Button>
    </div>
  );
}

function CleanupTab({ data, text, onAnalyzeCleanup }: InsightRailProps) {
  return (
    <div className="space-y-3">
      {data.cleanup.map((item) => (
        <div className="rounded-md border border-border bg-background p-3" key={item.path}>
          <div className="font-mono text-foreground">{item.path}</div>
          <div className="mt-1 text-muted-foreground">{item.action}: {item.reason}</div>
          <div className="mt-2 rounded bg-muted px-2 py-1 text-[11px] text-muted-foreground">
            {decisionForPath(data, item.path, text)}
          </div>
        </div>
      ))}
      {!data.cleanup.length ? <p className="text-muted-foreground">{text.empty.noCleanup}</p> : null}
      <Button onClick={onAnalyzeCleanup} size="sm" variant="outline">{text.actions.analyze}</Button>
    </div>
  );
}

function decisionForPath(data: V2Data, path: string, text: V2Copy) {
  const decision = data.reviewSession.reviewFiles.find((file) => file.path === path)?.decision ?? "pending";
  return text.review.decisions[decision];
}

function RiskTab({ data, text }: InsightRailProps) {
  const risk = data.reviewSession.riskAssessment;
  return (
    <div className="space-y-4 text-muted-foreground">
      <Section title={text.insight.risk}>
        <p className="font-medium text-amber-400">{data.riskLabel} ({risk.score}/100)</p>
      </Section>
      <Section title={text.insight.impact}>
        {risk.reasons.map((item) => <p key={`${item.type}-${item.message}`}>- {item.message}</p>)}
        {!risk.reasons.length ? <p>- {text.insight.lowRisk}</p> : null}
      </Section>
    </div>
  );
}

function CommitTab({ data, text, onPreview, onSuggestCommit }: InsightRailProps) {
  const plan = data.reviewSession.commitPlan;
  return (
    <div className="space-y-4 text-muted-foreground">
      <Section title={text.insight.commit}>
        <p className="font-mono text-foreground">{plan.message ?? text.empty.noCommit}</p>
        <p>{text.insight.score}: {Math.round(plan.confidence * 100)} / 100</p>
        <p>{plan.recommendedFiles.length} {text.commitRail.included} / {plan.excludedFiles.length} {text.commitRail.excluded}</p>
      </Section>
      <div className="flex gap-2">
        <Button onClick={onSuggestCommit} size="sm" variant="outline">{text.actions.suggest}</Button>
        <Button onClick={() => onPreview(text.danger.commit)} size="sm">{text.actions.preview}</Button>
      </div>
    </div>
  );
}

function Section({ children, title }: { children: ReactNode; title: string }) {
  return (
    <section className="space-y-2 border-b border-border pb-4 last:border-b-0">
      <h3 className="font-semibold text-foreground">{title}</h3>
      <div className="space-y-1 text-muted-foreground">{children}</div>
    </section>
  );
}
