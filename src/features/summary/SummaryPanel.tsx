import { MessageSquareText } from "lucide-react";
import { Button } from "../../components/ui/Button";
import type { AppCopy } from "../../lib/i18n/copy";
import type { SummaryResult } from "../../types/contracts";

interface SummaryPanelProps {
  canGenerate: boolean;
  changedFiles: number;
  error: string | null;
  onGenerate: () => void;
  result: SummaryResult | null;
  status: string;
  text: AppCopy["summary"];
}

export function SummaryPanel({ canGenerate, changedFiles, error, onGenerate, result, status, text }: SummaryPanelProps) {
  return (
    <>
      <div className="min-w-0 overflow-auto p-3 text-sm">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">{text.title}</h2>
            <p className="text-xs text-muted-foreground">{text.changedFiles(changedFiles)}</p>
          </div>
          <Button disabled={!canGenerate || status === "loading"} onClick={onGenerate} size="sm">
            <MessageSquareText className="h-3.5 w-3.5" />
            {status === "loading" ? text.generating : text.generate}
          </Button>
        </div>
        {error ? <p className="text-xs text-amber-600">{error}</p> : null}
        {result ? (
          <div className="grid grid-cols-3 gap-3 text-xs">
            <SummaryList items={result.mainChanges} title={text.mainChanges} />
            <SummaryList items={result.possibleImpact} title={text.impact} />
            <SummaryList items={result.suggestedVerification} title={text.verify} />
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{text.empty}</p>
        )}
      </div>
      <div className="border-l border-border p-3 text-xs">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-medium">{text.mode}</span>
          <span className="rounded-sm bg-muted px-1.5 py-0.5 text-muted-foreground">{result?.mode ?? text.idle}</span>
        </div>
        {result?.warnings.length ? (
          <ul className="space-y-1 text-muted-foreground">
            {result.warnings.map((warning) => (
              <li className="line-clamp-2" key={warning}>
                {warning}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{text.warningsEmpty}</p>
        )}
      </div>
    </>
  );
}

function SummaryList({ items, title }: { items: string[]; title: string }) {
  return (
    <div className="min-w-0">
      <h3 className="mb-1 font-medium text-muted-foreground">{title}</h3>
      <ul className="space-y-1">
        {items.map((item) => (
          <li className="line-clamp-2" key={item}>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
