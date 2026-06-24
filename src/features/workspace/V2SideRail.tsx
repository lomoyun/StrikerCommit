import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AsyncStatus, ReviewSessionInsight, SessionTurn, TurnEvent } from "../../types/contracts";
import { InsightRail } from "./V2InsightRail";
import type { V2Data } from "./v2Model";

interface SideRailProps {
  data: V2Data;
  insight?: ReviewSessionInsight;
  insightError?: string | null;
  insightStatus?: AsyncStatus;
  scopeLabel: string;
  scopePaths: string[] | null;
  selectedTurn: SessionTurn | null;
  text: V2Copy;
  onAnalyzeCleanup: () => void;
  onGenerateSummary: () => void;
  onPreview: (message: string) => void;
  onSaveTurnEventToContext?: (turn: SessionTurn, event: TurnEvent, eventIndex: number) => void;
  onSuggestCommit: () => void;
}

export function SideRail(props: SideRailProps) {
  return (
    <aside className="h-full min-h-0 min-w-0 overflow-hidden border-l border-border bg-panel">
      <InsightRail
        data={props.data}
        insight={props.insight}
        insightError={props.insightError}
        insightStatus={props.insightStatus}
        scopeLabel={props.scopeLabel}
        scopePaths={props.scopePaths}
        selectedTurn={props.selectedTurn}
        text={props.text}
        onAnalyzeCleanup={props.onAnalyzeCleanup}
        onGenerateSummary={props.onGenerateSummary}
        onPreview={props.onPreview}
        onSaveTurnEventToContext={props.onSaveTurnEventToContext}
        onSuggestCommit={props.onSuggestCommit}
      />
    </aside>
  );
}
