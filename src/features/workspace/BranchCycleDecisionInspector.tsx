import { AlertTriangle, Check, Clipboard, GitCommit, ShieldCheck } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AppError, AsyncStatus, ReviewSessionSummary } from "../../types/contracts";
import type { BranchCycleViewModel } from "./branchCycleModel";
import type { DecisionFinding } from "./branchCycleDecisionModel";
import type { FactChainGraphViewNode } from "./factChainGraphPresenter";
import type { PartialReviewContext } from "./reviewContextModel";

interface BranchCycleDecisionInspectorProps {
  error?: AppError | null;
  evidence: BranchCycleViewModel["evidence"];
  finding: DecisionFinding | null;
  inspectedNode: FactChainGraphViewNode | null;
  loading: boolean;
  proposalCommands?: string;
  proposalMessage?: string;
  sessions: ReviewSessionSummary[];
  shellErrors: AppError[];
  stale: boolean;
  text: V2Copy;
  warnings: string[];
  workspaceError?: AppError | null;
  workspaceStatus?: AsyncStatus;
  onAcknowledge: (finding: DecisionFinding, reason: string) => void;
  onAssign: (finding: DecisionFinding, sessionId: string, reason: string) => void;
  onExclude: (finding: DecisionFinding) => void;
  onEditProposal: (message: string) => void;
  onNavigate: (context: PartialReviewContext) => void;
}

export function BranchCycleDecisionInspector(props: BranchCycleDecisionInspectorProps) {
  const [reason, setReason] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [copied, setCopied] = useState(false);
  const [proposalMessage, setProposalMessage] = useState("");
  const copy = props.text.workspace.overview;
  const finding = props.finding;
  const actions = new Set(finding?.actions.map((action) => action.kind) ?? []);
  const rule = finding ? copy.decisionRules[finding.ruleId] : null;

  useEffect(() => {
    setReason("");
    setSessionId("");
    setCopied(false);
    setProposalMessage(props.proposalMessage ?? "");
  }, [finding?.id, props.proposalMessage]);

  async function copyCommands() {
    if (!props.proposalCommands) return;
    await window.navigator.clipboard.writeText(props.proposalCommands);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <aside className="h-fit rounded-xl border border-border bg-panel p-4 xl:sticky xl:top-0" aria-label={copy.decisionInspector}>
      <div className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-success" /><h2 className="text-sm font-semibold">{copy.decisionInspector}</h2></div>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{copy.evidenceInspectorDesc}</p>
      {props.stale ? <InspectorWarning message={copy.workspaceStale} /> : null}
      {finding && rule ? (
        <div className="mt-4 space-y-3 text-xs">
          <section className="rounded-lg border border-warning/30 bg-warning/5 p-3">
            <div className="font-semibold text-foreground">{rule.summary}</div>
            <div className="mt-1 break-words font-mono text-[11px] text-muted-foreground">{finding.subject}</div>
          </section>
          <InspectorSection label={copy.why} value={rule.why} />
          <InspectorSection label={copy.evidence} value={finding.evidenceRefs.length ? finding.evidenceRefs.join(" · ") : copy.noDirectEvidence} mono />
          <InspectorSection label={copy.doesNotProve} value={rule.doesNotProve} />
          <InspectorSection label={copy.impact} value={rule.impact} />
          <div className="border-t border-border pt-3">
            <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{copy.actions}</div>
            <div className="space-y-2">
              {actions.has("navigate") && finding.target ? <ActionButton label={copy.viewEvidence} onClick={() => props.onNavigate(finding.target!)} /> : null}
              {actions.has("exclude") ? <ActionButton label={copy.excludeFromPlan} onClick={() => props.onExclude(finding)} /> : null}
              {actions.has("copyCommand") && props.proposalCommands ? (
                <ActionButton icon={copied ? <Check className="h-3.5 w-3.5" /> : <Clipboard className="h-3.5 w-3.5" />} label={copied ? copy.copied : copy.copyCommands} onClick={() => void copyCommands()} />
              ) : null}
              {actions.has("editProposal") && props.proposalMessage ? <ProposalEditor copy={copy} message={proposalMessage} onChange={setProposalMessage} onSave={props.onEditProposal} /> : null}
              {actions.has("assign") ? (
                <div className="space-y-2 rounded-lg border border-border bg-subtle p-2">
                  <select className="h-9 w-full rounded-md border border-border bg-background px-2 text-xs" aria-label={copy.assignToSession} value={sessionId} onChange={(event) => setSessionId(event.target.value)}>
                    <option value="">{copy.assignToSession}</option>
                    {props.sessions.map((session) => <option key={session.id} value={session.id}>{session.title}</option>)}
                  </select>
                  <ReasonInput label={copy.assignmentReason} value={reason} onChange={setReason} />
                  <ActionButton disabled={!sessionId || !reason.trim()} label={copy.assign} onClick={() => props.onAssign(finding, sessionId, reason.trim())} />
                </div>
              ) : null}
              {actions.has("acknowledge") ? (
                <div className="space-y-2 rounded-lg border border-border bg-subtle p-2">
                  <ReasonInput label={copy.acknowledgeReason} value={reason} onChange={setReason} />
                  <ActionButton disabled={!reason.trim()} label={copy.acknowledge} onClick={() => props.onAcknowledge(finding, reason.trim())} />
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : (
        <>
          <NodeEvidence node={props.inspectedNode} text={props.text} />
          {props.proposalMessage ? (
            <div className="mt-3 space-y-2">
              <ProposalEditor copy={copy} message={proposalMessage} onChange={setProposalMessage} onSave={props.onEditProposal} />
              {props.proposalCommands ? <ActionButton icon={copied ? <Check className="h-3.5 w-3.5" /> : <Clipboard className="h-3.5 w-3.5" />} label={copied ? copy.copied : copy.copyCommands} onClick={() => void copyCommands()} /> : null}
            </div>
          ) : null}
        </>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2">
        {Object.entries(props.evidence).map(([level, count]) => (
          <div className="flex items-center justify-between rounded-md border border-border bg-subtle px-2 py-1.5 text-xs" key={level}>
            <span className="capitalize text-muted-foreground">{level}</span><strong className="font-mono">{count}</strong>
          </div>
        ))}
      </div>
      {props.loading || props.workspaceStatus === "loading" ? <div className="mt-4 text-xs text-muted-foreground">{copy.resolvingCycle}</div> : null}
      {props.error ? <InspectorWarning message={props.error.message} /> : null}
      {props.workspaceError ? <InspectorWarning message={props.workspaceError.message} /> : null}
      {props.shellErrors.map((error) => <InspectorWarning key={error.code + error.message} message={error.message} />)}
      {props.warnings.map((warning) => <InspectorWarning key={warning} message={warning} />)}
      <div className="mt-4 rounded-lg border border-border bg-background p-3 text-xs leading-5 text-muted-foreground">
        <div className="mb-1 flex items-center gap-2 font-medium text-foreground"><GitCommit className="h-3.5 w-3.5" />{copy.commitTruth}</div>
        {copy.commitTruthDesc}
      </div>
    </aside>
  );
}

function NodeEvidence({ node, text }: { node: FactChainGraphViewNode | null; text: V2Copy }) {
  const copy = text.workspace.overview;
  if (!node) return <div className="mt-4 rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground">{copy.focusNodeHint}</div>;
  return <div className="mt-4 rounded-lg border border-accent/30 bg-accent/5 p-3 text-xs"><div className="font-semibold">{node.label}</div><div className="mt-1 text-muted-foreground">{node.detail}</div><div className="mt-2">{copy.truthLayer}: {node.truthLayer} · {copy.evidenceLevel}: {node.evidenceLevel}</div></div>;
}

function InspectorSection({ label, mono, value }: { label: string; mono?: boolean; value: string }) {
  return <section><div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</div><div className={mono ? "mt-1 break-words font-mono leading-5" : "mt-1 leading-5"}>{value}</div></section>;
}
function ReasonInput({ label, onChange, value }: { label: string; onChange: (value: string) => void; value: string }) {
  return <input className="h-9 w-full rounded-md border border-border bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" aria-label={label} placeholder={label} value={value} onChange={(event) => onChange(event.target.value)} />;
}
function ProposalEditor({ copy, message, onChange, onSave }: { copy: V2Copy["workspace"]["overview"]; message: string; onChange: (value: string) => void; onSave: (value: string) => void }) {
  return <div className="space-y-2 rounded-lg border border-border bg-subtle p-2"><input className="h-9 w-full rounded-md border border-border bg-background px-2 font-mono text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" aria-label={copy.proposalMessage} value={message} onChange={(event) => onChange(event.target.value)} /><ActionButton disabled={!message.trim()} label={copy.saveProposal} onClick={() => onSave(message.trim())} /></div>;
}
function ActionButton({ disabled, icon, label, onClick }: { disabled?: boolean; icon?: ReactNode; label: string; onClick: () => void }) {
  return <button className="flex min-h-9 w-full items-center justify-center gap-2 rounded-md border border-border bg-selected px-3 text-xs font-medium hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent" disabled={disabled} onClick={onClick} type="button">{icon}{label}</button>;
}
function InspectorWarning({ message }: { message: string }) {
  return <div className="mt-3 flex gap-2 rounded-lg border border-warning/30 bg-warning/5 p-3 text-xs leading-5 text-warning"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span>{message}</span></div>;
}
