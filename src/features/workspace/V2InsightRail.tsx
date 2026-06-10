import { CheckCircle2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { V2Data } from "./v2Model";

interface InsightRailProps {
  data: V2Data;
  text: V2Copy;
  onAnalyzeCleanup: () => void;
  onGenerateSummary: () => void;
  onPreview: (message: string) => void;
  onSuggestCommit: () => void;
}

export function InsightRail({
  data,
  text,
  onAnalyzeCleanup,
  onGenerateSummary,
  onPreview,
  onSuggestCommit,
}: InsightRailProps) {
  return (
    <aside className="min-w-0 overflow-auto border-l border-border bg-panel p-3">
      <h2 className="mb-3 text-sm font-semibold">{text.insight.title}</h2>
      <InsightBlock action={text.review.copy} title={text.insight.summary} onAction={onGenerateSummary}>
        {(data.summary?.mainChanges ?? [text.empty.noSummary]).map((item) => <p key={item}>{item}</p>)}
      </InsightBlock>
      <InsightBlock action={text.actions.analyze} title={text.insight.cleanup} onAction={onAnalyzeCleanup}>
        {data.cleanup.map((item) => <p key={item.path}>{item.action}: {item.path}</p>)}
        {!data.cleanup.length ? <p>{text.empty.noCleanup}</p> : null}
      </InsightBlock>
      <InsightBlock title={text.insight.risk}>
        <p>{data.riskLabel}</p>
        {(data.summary?.possibleImpact ?? []).map((item) => <p key={item}>{item}</p>)}
      </InsightBlock>
      <InsightBlock action={text.actions.suggest} title={text.insight.commit} onAction={onSuggestCommit}>
        <p>{data.commit?.message ?? text.empty.noCommit}</p>
        <p>{text.insight.score}: {Math.round((data.commit?.confidence ?? 0) * 100)} / 100</p>
        <Button className="mt-2" onClick={() => onPreview(text.danger.commit)} size="sm" variant="outline">
          <CheckCircle2 className="h-3.5 w-3.5" />
          {text.actions.preview}
        </Button>
      </InsightBlock>
    </aside>
  );
}

function InsightBlock({
  action,
  children,
  onAction,
  title,
}: {
  action?: string;
  children: ReactNode;
  onAction?: () => void;
  title: string;
}) {
  return (
    <div className="mb-3 rounded-md border border-border bg-background p-3 text-xs">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="font-semibold">{title}</h3>
        {action && onAction ? <Button onClick={onAction} size="sm" variant="ghost">{action}</Button> : null}
      </div>
      <div className="space-y-1 text-muted-foreground">{children}</div>
    </div>
  );
}
