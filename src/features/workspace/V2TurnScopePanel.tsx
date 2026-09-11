import { useEffect, useState } from "react";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AsyncStatus, CleanupSuggestion, SessionTurn } from "../../types/contracts";
import type { CommitPlan, ReviewFile, RiskAssessment } from "../../types/reviewSession";
import { buildTurnEventGroups, turnEventGroupTitle } from "./turnEventModel";
import { buildTurnScopeSummary } from "./turnScopeModel";
import { turnStatusClass } from "./V2TurnTimeline";

interface TurnScopePanelProps {
  cleanup: CleanupSuggestion[];
  commitPlan: CommitPlan;
  files: ReviewFile[];
  riskAssessment: RiskAssessment;
  text: V2Copy;
  turn: SessionTurn | null;
  turnError?: string | null;
  turnStatus?: AsyncStatus;
  onRetryTurn?: () => void;
}

export function TurnScopePanel(props: TurnScopePanelProps) {
  const [expanded, setExpanded] = useState(false);
  const turnId = props.turn?.id;
  const hasTurn = Boolean(props.turn);

  useEffect(() => {
    setExpanded(hasTurn);
  }, [hasTurn, turnId]);

  const summary = buildTurnScopeSummary({
    cleanup: props.cleanup,
    commitPlan: props.commitPlan,
    reviewFiles: props.files,
    riskAssessment: props.riskAssessment,
    turn: props.turn,
  });

  return (
    <div className="mb-4 space-y-3 rounded border border-border bg-panel p-3 text-xs">
      <PanelHeader text={props.text} turn={props.turn} />
      <ScopeStats summary={summary} text={props.text} />
      {props.turn ? (
        <>
          <TurnLoadState error={props.turnError} status={props.turnStatus} onRetry={props.onRetryTurn} text={props.text} />
          <Conversation text={props.text} turn={props.turn} />
          <CommandList text={props.text} turn={props.turn} />
          <RiskList reasons={summary.riskReasons} text={props.text} />
          <CommitScope included={summary.includedCount} excluded={summary.excludedCount} text={props.text} />
        </>
      ) : (
        <SessionOverview summary={summary} text={props.text} />
      )}
      <button
        aria-expanded={expanded}
        className="text-[11px] font-medium text-foreground hover:text-accent"
        onClick={() => setExpanded((value) => !value)}
        type="button"
      >
        {expanded ? props.text.review.scope.hideDetails : props.text.review.scope.showDetails}
      </button>
      {expanded ? <TurnDetails files={props.files} text={props.text} turn={props.turn} /> : null}
    </div>
  );
}

function TurnLoadState({ error, onRetry, status, text }: { error?: string | null; onRetry?: () => void; status?: AsyncStatus; text: V2Copy }) {
  if (status !== "loading" && !error) return null;
  if (error) {
    return (
      <div className="flex items-center justify-between gap-2 rounded border border-danger/30 bg-danger-soft px-2 py-1 text-[11px] text-danger">
        <span className="min-w-0 truncate">{error}</span>
        {onRetry ? (
          <button className="shrink-0 rounded border border-current/30 px-1.5 py-0.5 hover:bg-danger-soft" onClick={onRetry} type="button">
            {text.workspace.state.retry}
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <div className="space-y-1 rounded border border-accent/30 bg-accent-soft px-2 py-2">
      <div className="text-[11px] text-accent">{text.review.loadingTurnDetail}</div>
      <div className="h-1.5 animate-pulse rounded bg-accent/20" />
      <div className="h-1.5 w-2/3 animate-pulse rounded bg-accent/20" />
    </div>
  );
}

function SessionOverview({ summary, text }: { summary: ReturnType<typeof buildTurnScopeSummary>; text: V2Copy }) {
  return (
    <div className="space-y-2">
      <div className="rounded border border-border bg-background px-2 py-1 text-muted-foreground">
        {text.review.scope.commitScope}: <span className="font-mono text-foreground">{summary.includedCount}</span> {text.review.scope.included} / <span className="font-mono text-foreground">{summary.excludedCount}</span> {text.review.scope.excluded}
      </div>
      <div className="rounded border border-border bg-background px-2 py-1 text-muted-foreground">
        {text.review.scope.risk}: <span className="font-mono text-foreground">{summary.riskScore}/100</span>
      </div>
    </div>
  );
}

function PanelHeader({ text, turn }: { text: V2Copy; turn: SessionTurn | null }) {
  if (!turn) {
    return (
      <div>
        <div className="font-semibold text-foreground">{text.review.scope.session}</div>
        <div className="mt-1 text-[11px] text-muted-foreground">{text.review.scope.allTurns}</div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between gap-2">
      <div>
        <div className="font-semibold text-foreground">Turn {turn.index}</div>
        <div className="mt-1 text-[11px] text-muted-foreground">{turn.startedAt}</div>
      </div>
      <span className={turnStatusClass(turn.status)}>{turn.status}</span>
    </div>
  );
}

function ScopeStats({ summary, text }: { summary: ReturnType<typeof buildTurnScopeSummary>; text: V2Copy }) {
  const stats = [
    [text.review.scope.files, summary.fileCount],
    [text.review.scope.commands, summary.commandCount],
    [text.review.scope.cleanup, summary.cleanupCount],
    [text.review.scope.risk, summary.riskScore],
  ];

  return (
    <div className="grid grid-cols-2 gap-2">
      {stats.map(([label, value]) => (
        <div className="rounded border border-border bg-background px-2 py-1" key={label}>
          <div className="text-[10px] uppercase text-muted-foreground">{label}</div>
          <div className="font-mono font-medium text-foreground">{value}</div>
        </div>
      ))}
      <div className="col-span-2 rounded border border-border bg-background px-2 py-1 font-mono">
        <span className="text-accent">+{summary.additions}</span>
        <span className="mx-2 text-muted-foreground">/</span>
        <span className="text-danger">-{summary.deletions}</span>
      </div>
    </div>
  );
}

function Conversation({ text, turn }: { text: V2Copy; turn: SessionTurn | null }) {
  if (!turn) return null;
  return (
    <div className="space-y-1">
      <p className="line-clamp-3 text-muted-foreground"><span className="text-foreground">{text.review.scope.user}:</span> {turn.userMessageSummary}</p>
      <p className="line-clamp-3 text-muted-foreground"><span className="text-foreground">{text.review.scope.agent}:</span> {turn.assistantMessageSummary}</p>
    </div>
  );
}

function CommandList({ text, turn }: { text: V2Copy; turn: SessionTurn | null }) {
  if (!turn) return null;
  return (
    <div className="space-y-1">
      <div className="font-medium text-foreground">{text.review.scope.commands}</div>
      {turn.commands.slice(0, 4).map((command) => (
        <div className="truncate rounded bg-background px-2 py-1 font-mono text-[11px] text-muted-foreground" key={`${turn.id}-${command.command}`}>
          {command.status}{command.exitCode === undefined ? "" : `:${command.exitCode}`} {command.command}
        </div>
      ))}
      {turn.commands.length > 4 ? <div className="text-[11px] text-muted-foreground">{text.review.moreCommands.replace("{count}", String(turn.commands.length - 4))}</div> : null}
      {!turn.commands.length ? <div className="text-[11px] text-muted-foreground">{text.review.scope.noCommands}</div> : null}
    </div>
  );
}

function RiskList({ reasons, text }: { reasons: RiskAssessment["reasons"]; text: V2Copy }) {
  return (
    <div className="space-y-1">
      <div className="font-medium text-foreground">{text.review.scope.risk}</div>
      {reasons.slice(0, 3).map((reason) => <p className="text-muted-foreground" key={`${reason.type}-${reason.message}`}>- {reason.message}</p>)}
      {!reasons.length ? <p className="text-muted-foreground">{text.review.scope.noRisk}</p> : null}
    </div>
  );
}

function CommitScope({ included, excluded, text }: { included: number; excluded: number; text: V2Copy }) {
  return (
    <div className="rounded border border-border bg-background px-2 py-1 text-muted-foreground">
      {text.review.scope.commitScope}: <span className="font-mono text-foreground">{included}</span> {text.review.scope.included} / <span className="font-mono text-foreground">{excluded}</span> {text.review.scope.excluded}
    </div>
  );
}

function TurnDetails({ files, text, turn }: { files: ReviewFile[]; text: V2Copy; turn: SessionTurn | null }) {
  return (
    <div className="space-y-3 border-t border-border pt-3">
      <DetailConversation text={text} turn={turn} />
      <DetailPromptTrace text={text} turn={turn} />
      <DetailAnalysis text={text} turn={turn} />
      <DetailCommands text={text} turn={turn} />
      <DetailFiles files={files} text={text} turn={turn} />
    </div>
  );
}

function DetailConversation({ text, turn }: { text: V2Copy; turn: SessionTurn | null }) {
  if (!turn) {
    return <p className="text-muted-foreground">{text.review.scope.detailsSession}</p>;
  }

  return (
    <div className="space-y-2">
      <div className="font-medium text-foreground">{text.review.scope.conversation}</div>
      <p className="text-muted-foreground"><span className="text-foreground">{text.review.scope.user}:</span> {turn.userMessageSummary}</p>
      <p className="text-muted-foreground"><span className="text-foreground">{text.review.scope.agent}:</span> {turn.assistantMessageSummary}</p>
      {turn.endedAt ? <p className="text-[11px] text-muted-foreground">{text.review.endedLabel}{turn.endedAt}</p> : null}
    </div>
  );
}

function DetailAnalysis({ text, turn }: { text: V2Copy; turn: SessionTurn | null }) {
  const analysis = turn?.analysisSnapshot;
  if (!analysis) return null;
  return (
    <div className="space-y-1 rounded border border-border bg-background px-2 py-1">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-foreground">{text.review.scope.turnAnalysis}</span>
        <span className="text-[11px] text-muted-foreground">{analysis.source}</span>
      </div>
      <p className="text-muted-foreground">{text.insight.risk} <span className="font-mono text-foreground">{analysis.riskScore}/100</span></p>
      <p className="font-mono text-[11px] text-foreground">{analysis.commitMessage}</p>
      <p className="font-mono text-[11px] text-muted-foreground">
        {analysis.includedFiles.length} {text.review.scope.included} / {analysis.excludedFiles.length} {text.review.scope.excluded}
      </p>
      {analysis.riskReasons.slice(0, 3).map((reason) => <p className="text-[11px] text-muted-foreground" key={reason}>- {reason}</p>)}
      {analysis.warnings.map((warning) => <p className="text-[11px] text-amber-400" key={warning}>{warning}</p>)}
    </div>
  );
}

function DetailPromptTrace({ text, turn }: { text: V2Copy; turn: SessionTurn | null }) {
  const groups = buildTurnEventGroups(turn);
  if (!groups.length) return null;
  return (
    <div className="space-y-2">
      <div className="font-medium text-foreground">{text.review.promptTrace}</div>
      {groups.map((group) => (
        <details className="rounded border border-border bg-background" key={group.id} open={group.defaultOpen}>
          <summary className="cursor-pointer px-2 py-1 text-[11px] font-medium text-foreground">
            {turnEventGroupTitle(group.id, text)} <span className="text-muted-foreground">({group.events.length})</span>
          </summary>
          <div className="space-y-1 border-t border-border px-2 py-2">
            {group.events.map((event, index) => (
              <div className="rounded bg-subtle px-2 py-1" key={`${group.id}-${index}-${event.summary}`}>
                <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                  <span className="truncate text-foreground">{event.title}</span>
                  <span className="shrink-0 text-muted-foreground">{event.redacted ? "redacted" : event.source}</span>
                </div>
                <p className="whitespace-pre-wrap text-[11px] leading-4 text-muted-foreground">{event.excerpt}</p>
              </div>
            ))}
          </div>
        </details>
      ))}
    </div>
  );
}

function DetailCommands({ text, turn }: { text: V2Copy; turn: SessionTurn | null }) {
  if (!turn) return null;
  return (
    <div className="space-y-1">
      <div className="font-medium text-foreground">{text.review.scope.commandHistory}</div>
      {turn.commands.map((command) => (
        <div className="space-y-1 border-b border-border py-1 last:border-b-0" key={`${turn.id}-detail-${command.command}`}>
          <div className="break-all font-mono text-[11px] text-foreground">{command.command}</div>
          <div className="text-[11px] text-muted-foreground">
            {command.status}{command.exitCode === undefined ? "" : ` / exit ${command.exitCode}`}
          </div>
          {command.outputSummary ? <div className="text-[11px] text-muted-foreground">{command.outputSummary}</div> : null}
        </div>
      ))}
      {!turn.commands.length ? <div className="text-[11px] text-muted-foreground">{text.review.scope.noCommandMeta}</div> : null}
    </div>
  );
}

function DetailFiles({ files, text, turn }: { files: ReviewFile[]; text: V2Copy; turn: SessionTurn | null }) {
  return (
    <div className="space-y-1">
      <div className="font-medium text-foreground">{text.review.scope.scopedFiles}</div>
      {files.map((file) => (
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 border-b border-border py-1 last:border-b-0" key={`${turn?.id ?? "session"}-${file.path}`}>
          <div className="min-w-0">
            <div className="truncate font-mono text-[11px] text-foreground">{file.path}</div>
            <div className="truncate text-[11px] text-muted-foreground">{reasonForFile(turn, file.path) ?? file.reason ?? file.status}</div>
          </div>
          <div className="text-right text-[11px]">
            <div className="text-muted-foreground">{file.status}</div>
            <div className="font-mono"><span className="text-accent">+{file.additions}</span> <span className="text-danger">-{file.deletions}</span></div>
          </div>
        </div>
      ))}
      {!files.length ? <div className="text-[11px] text-muted-foreground">{text.review.scope.noFiles}</div> : null}
    </div>
  );
}

function reasonForFile(turn: SessionTurn | null, path: string) {
  return turn?.changedFiles.find((file) => file.path === path)?.reason;
}
