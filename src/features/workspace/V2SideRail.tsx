import type { V2Copy } from "../../lib/i18n/v2Copy";
import { InsightRail } from "./V2InsightRail";
import type { V2Data } from "./v2Model";

interface SideRailProps {
  data: V2Data;
  scopeLabel: string;
  scopePaths: string[] | null;
  text: V2Copy;
  onAnalyzeCleanup: () => void;
  onGenerateSummary: () => void;
  onPreview: (message: string) => void;
  onSuggestCommit: () => void;
}

export function SideRail(props: SideRailProps) {
  return (
    <aside className="min-w-0 overflow-hidden border-l border-border bg-panel">
      <InsightRail
        data={props.data}
        scopeLabel={props.scopeLabel}
        scopePaths={props.scopePaths}
        text={props.text}
        onAnalyzeCleanup={props.onAnalyzeCleanup}
        onGenerateSummary={props.onGenerateSummary}
        onPreview={props.onPreview}
        onSuggestCommit={props.onSuggestCommit}
      />
    </aside>
  );
}
