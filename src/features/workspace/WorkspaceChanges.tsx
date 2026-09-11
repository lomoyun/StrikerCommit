import { ChevronDown, ChevronRight, Copy, FileClock, FileCode2, GitCommitHorizontal, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { WorkbenchPanels } from "../../components/layout/WorkbenchPanels";
import { useVisualCopy } from "../../lib/i18n/visualCopy";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatusBadge, type StatusTone } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AppError, AsyncStatus, FileChange, GitCommitNode } from "../../types/contracts";
import { commitPlanInput } from "../../types/commitPlan";
import type { ReviewFile } from "../../types/reviewSession";
import {
  applyCommitPlanAdjustments,
  buildCommitPlanDraft,
  commitPlanCommands,
  commitProposalCommands,
  commitProposalText,
  type CommitPlanDraft,
  type CommitPlanAdjustments,
  type CommitProposal,
  type CommitProposalConfidence,
  type EvidenceLevel,
  type ExcludedFileProposal,
} from "./commitProposalModel";
import { evidenceLabel } from "./evidenceModel";
import { GitBindingPanel } from "./GitBindingPanel";
import { GitTreePanel } from "./GitContextPanels";
import { ScopedDiffPane } from "./V2ScopedDiffPane";
import { useCommitPlan, type CommitPlanSource } from "./useCommitPlan";
import { fileExtensionLabel, groupTurnFiles } from "./turnFileGroupingModel";
import {
  fileStats,
  fileStatusCode,
  fileStatusTone,
  riskLabelText,
  riskTone,
  sourceTurnsForFile,
} from "./workspaceSelectors";
import type { ReviewDiffMode, V2Data } from "./v2Model";

interface WorkspaceChangesProps {
  taskId?: string;
  branchLogError?: AppError | null;
  branchLogs?: Record<string, GitCommitNode[]>;
  branchLogStatus?: AsyncStatus;
  data: V2Data;
  diffMode: ReviewDiffMode;
  selectedCommitProposalId?: string | null;
  selectedFilePath?: string | null;
  selectedTurnId: string;
  text: V2Copy;
  onDiffModeChange: (mode: ReviewDiffMode) => void;
  onLoadBranchLog?: (branchName: string) => void;
  onOpenSourceTurn: (turnId: string, file: FileChange) => void;
  onPreview: (message: string) => void;
  onSelectCommitProposal: (proposalId: string, filePath?: string) => void;
  onSelectFile: (change: FileChange) => void;
  onSwitchGitBranch?: (branchName: string) => Promise<void> | void;
}

export function WorkspaceChanges(props: WorkspaceChangesProps) {
  const [query, setQuery] = useState("");
  const files = props.data.reviewSession.reviewFiles;
  const selectedTurn = props.data.reviewSession.turns.find((turn) => turn.id === props.selectedTurnId) ?? null;
  const scopedFiles = useMemo(() => {
    if (!selectedTurn) return files;
    const paths = new Set(selectedTurn.changedFiles.map((file) => file.path));
    return files.filter((file) => paths.has(file.path));
  }, [files, selectedTurn]);
  const visibleFiles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return scopedFiles.filter((file) => !normalized || file.path.toLowerCase().includes(normalized));
  }, [scopedFiles, query]);
  const fallbackCommitPlan = useMemo(() => buildCommitPlanDraft({
    files,
    riskAssessment: props.data.reviewSession.riskAssessment,
    turns: props.data.reviewSession.turns,
  }), [files, props.data.reviewSession.riskAssessment, props.data.reviewSession.turns]);
  const deterministicInput = useMemo(() => commitPlanInput(
    files,
    props.data.reviewSession.turns,
    props.data.reviewSession.riskAssessment.level,
  ), [files, props.data.reviewSession.riskAssessment.level, props.data.reviewSession.turns]);
  const commitPlan = useCommitPlan(deterministicInput, fallbackCommitPlan);

  const copy = useVisualCopy();
  const [tab, setTab] = useState<"plan" | "diff">("plan");
  const selectedInside = useRef<string | null>(null);
  useEffect(() => {
    if (props.selectedCommitProposalId && props.selectedCommitProposalId !== selectedInside.current) setTab("plan");
    selectedInside.current = null;
  }, [props.selectedCommitProposalId]);
  const selectFile = (file: FileChange) => { setTab("diff"); props.onSelectFile(file); };
  return <WorkbenchPanels storageKey="adw.visual.changes" left={<ChangeFileTree
              data={props.data}
              files={visibleFiles}
              query={query}
              selectedFilePath={props.selectedFilePath}
              text={props.text}
              onQueryChange={setQuery}
              onOpenSourceTurn={props.onOpenSourceTurn}
              onSelectFile={selectFile}
            />} right={<GitTreePanel
              branchLogError={props.branchLogError}
              branchLogs={props.branchLogs}
              branchLogStatus={props.branchLogStatus}
              git={props.data.gitVisualization}
              text={props.text}
              onLoadBranchLog={props.onLoadBranchLog}
              onPreview={props.onPreview}
              onSwitchBranch={props.onSwitchGitBranch}
            />}
    toolbar={<div role="tablist" aria-label={copy.plan} className="flex gap-1">
      <button role="tab" aria-selected={tab === "plan"} className="workbench-tab !h-8" onClick={() => setTab("plan")}>{copy.plan}</button>
      <button role="tab" aria-selected={tab === "diff"} className="workbench-tab !h-8" onClick={() => setTab("diff")}>{copy.diff}</button>
    </div>}>
    <div className={tab === "plan" ? "h-full min-h-0 overflow-hidden" : "hidden"}><CommitPanel
              key={JSON.stringify([props.data.repositoryPath, props.taskId, props.data.reviewSession.id])}
              draftKey={JSON.stringify([props.data.repositoryPath, props.taskId, props.data.reviewSession.id])}
              baseDraft={commitPlan.data}
              commitPlanError={commitPlan.error}
              commitPlanSource={commitPlan.source}
              commitPlanStatus={commitPlan.status}
              data={props.data}
              selectedCommitProposalId={props.selectedCommitProposalId}
              text={props.text}
              onOpenSourceTurn={props.onOpenSourceTurn}
              onPreview={props.onPreview}
              onSelectCommitProposal={(id, path) => { selectedInside.current = id; setTab(path ? "diff" : "plan"); props.onSelectCommitProposal(id, path); }}
              onSelectFile={selectFile}
            /></div>
    <div className={tab === "diff" ? "h-full min-h-0 overflow-hidden" : "hidden"}><div className="grid h-full min-h-0 grid-rows-[38px_minmax(0,1fr)] overflow-hidden border-r border-border">
              <ChangesToolbar diffMode={props.diffMode} fileCount={visibleFiles.length} stats={fileStats(visibleFiles)} text={props.text} onDiffModeChange={props.onDiffModeChange} />
              <ScopedDiffPane
                data={props.data}
                diffMode={props.diffMode}
                files={visibleFiles}
                selectedFilePath={props.selectedFilePath}
                selectedTurn={selectedTurn}
                text={props.text}
                onPreview={props.onPreview}
                onSelectFile={selectFile}
              />
            </div></div>
  </WorkbenchPanels>;
}

function ChangeFileTree({
  data,
  files,
  query,
  selectedFilePath,
  text,
  onQueryChange,
  onOpenSourceTurn,
  onSelectFile,
}: {
  data: V2Data;
  files: ReviewFile[];
  query: string;
  selectedFilePath?: string | null;
  text: V2Copy;
  onQueryChange: (query: string) => void;
  onOpenSourceTurn: (turnId: string, file: FileChange) => void;
  onSelectFile: (change: FileChange) => void;
}) {
  const groups = groupTurnFiles(files);
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  function toggleGroup(groupId: string) {
    setCollapsedGroups((current) => (current.includes(groupId) ? current.filter((id) => id !== groupId) : [...current, groupId]));
  }

  return (
    <aside className="grid h-full min-h-0 grid-rows-[auto_minmax(0,1fr)] overflow-hidden border-r border-border bg-panel">
      <div className="border-b border-border p-3">
        <h2 className="mb-3 text-base font-semibold">{text.workspace.changes.title}</h2>
        <div className="flex h-8 items-center gap-2 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground">
          <Search className="h-3.5 w-3.5" />
          <input className="min-w-0 flex-1 bg-transparent outline-none" onChange={(event) => onQueryChange(event.target.value)} placeholder={text.workspace.files.search} value={query} />
        </div>
      </div>
      <div className="workspace-scrollbar min-h-0 overflow-auto p-3">
        {!files.length ? <EmptyState title={text.workspace.overview.noFiles} /> : null}
        {groups.map((group) => (
          <ChangeGroup
            collapsed={collapsedGroups.includes(group.id)}
            data={data}
            files={group.files}
            key={group.id}
            label={group.label}
            selectedFilePath={selectedFilePath}
            text={text}
            onOpenSourceTurn={onOpenSourceTurn}
            onSelectFile={onSelectFile}
            onToggle={() => toggleGroup(group.id)}
          />
        ))}
      </div>
    </aside>
  );
}

function ChangeGroup({
  collapsed,
  data,
  files,
  label,
  selectedFilePath,
  text,
  onSelectFile,
  onOpenSourceTurn,
  onToggle,
}: {
  collapsed: boolean;
  data: V2Data;
  files: ReviewFile[];
  label: string;
  selectedFilePath?: string | null;
  text: V2Copy;
  onSelectFile: (change: FileChange) => void;
  onOpenSourceTurn: (turnId: string, file: FileChange) => void;
  onToggle: () => void;
}) {
  return (
    <section className="mb-4 min-w-0">
      <button className="mb-2 flex w-full items-center justify-between rounded px-1 py-1 text-xs hover:bg-muted" onClick={onToggle} type="button">
        <span className="font-semibold text-foreground">{label}</span>
        <span className="inline-flex items-center gap-1.5 text-muted-foreground">
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono">{files.length}</span>
          {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>
      <div className={cn("space-y-1", collapsed && "hidden")}>
        {files.map((file) => (
          <FileTreeItem
            data={data}
            file={file}
            key={file.path}
            selected={selectedFilePath === file.path}
            text={text}
            onOpenSourceTurn={onOpenSourceTurn}
            onSelect={() => onSelectFile(file)}
          />
        ))}
      </div>
    </section>
  );
}

function FileTreeItem({
  data,
  file,
  selected,
  text,
  onOpenSourceTurn,
  onSelect,
}: {
  data: V2Data;
  file: ReviewFile;
  selected?: boolean;
  text: V2Copy;
  onOpenSourceTurn: (turnId: string, file: FileChange) => void;
  onSelect: () => void;
}) {
  const turns = sourceTurnsForFile(data.reviewSession.turns, file.path);
  const visibleTurns = turns.slice(0, 2);
  const overflowCount = Math.max(turns.length - visibleTurns.length, 0);
  return (
    <div className={cn("w-full rounded-lg border p-2 text-xs hover:bg-muted", selected ? "border-border bg-selected border-l-2 border-l-accent" : "border-border bg-background")}>
      <button className="flex w-full items-center justify-between gap-2 text-left" onClick={onSelect} type="button">
        <span className="min-w-0 truncate font-mono text-foreground">{file.path}</span>
        <span className="inline-flex shrink-0 items-center gap-1">
          <span className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground">{fileExtensionLabel(file.path)}</span>
          <StatusBadge className="h-5 px-1.5 text-[11px]" dot={false} tone={fileStatusTone(file.status)}>{fileStatusCode(file.status)}</StatusBadge>
        </span>
      </button>
      <div className="mt-2 flex items-center justify-between gap-2 text-muted-foreground">
        <span className="inline-flex min-w-0 items-center gap-1.5">
          <FileClock className="h-3.5 w-3.5 shrink-0" />
          {visibleTurns.length ? (
            <span className="inline-flex min-w-0 flex-wrap gap-1">
              {visibleTurns.map((turn) => (
                <button
                  className="rounded border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-[11px] leading-none text-accent hover:border-accent hover:bg-accent/15"
                  key={turn.id}
                  onClick={() => onOpenSourceTurn(turn.id, file)}
                  title={text.workspace.changes.openTurnInSession.replace("{index}", String(turn.index))}
                  type="button"
                >
                  Turn {turn.index}
                </button>
              ))}
              {overflowCount ? <span className="rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] leading-none">+{overflowCount}</span> : null}
            </span>
          ) : null}
        </span>
        <span className="font-mono"><span className="text-success">+{file.additions}</span> <span className="text-danger">-{file.deletions}</span></span>
      </div>
    </div>
  );
}

function ChangesToolbar({
  diffMode,
  fileCount,
  stats,
  text,
  onDiffModeChange,
}: {
  diffMode: ReviewDiffMode;
  fileCount: number;
  stats: ReturnType<typeof fileStats>;
  text: V2Copy;
  onDiffModeChange: (mode: ReviewDiffMode) => void;
}) {
  return (
    <div className="flex items-center justify-between border-b border-border bg-panel px-3 text-xs">
      <div className="flex items-center gap-3">
        <FileCode2 className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="font-mono">{fileCount} {text.review.files}</span>
        <span className="font-mono"><span className="text-success">+{stats.additions}</span> <span className="text-danger">-{stats.deletions}</span></span>
      </div>
      <div className="inline-flex rounded-md border border-border bg-background p-0.5">
        <button className={diffButton(diffMode === "unified")} onClick={() => onDiffModeChange("unified")} type="button">{text.review.unified}</button>
        <button className={diffButton(diffMode === "sideBySide")} onClick={() => onDiffModeChange("sideBySide")} type="button">{text.review.sideBySide}</button>
      </div>
    </div>
  );
}

const windowCommitDrafts = new Map<string, CommitPlanAdjustments>();
function CommitPanel({
  draftKey,
  baseDraft,
  commitPlanError,
  commitPlanSource,
  commitPlanStatus,
  data,
  selectedCommitProposalId,
  text,
  onOpenSourceTurn,
  onPreview,
  onSelectCommitProposal,
  onSelectFile,
}: {
  draftKey: string;
  baseDraft: CommitPlanDraft;
  commitPlanError: AppError | null;
  commitPlanSource: CommitPlanSource;
  commitPlanStatus: AsyncStatus;
  data: V2Data;
  selectedCommitProposalId?: string | null;
  text: V2Copy;
  onOpenSourceTurn: (turnId: string, file: FileChange) => void;
  onPreview: (message: string) => void;
  onSelectCommitProposal: (proposalId: string, filePath?: string) => void;
  onSelectFile: (change: FileChange) => void;
}) {
  const copy = useVisualCopy();
  const stats = fileStats(data.reviewSession.reviewFiles);
  const cached = windowCommitDrafts.get(draftKey);
  const [manuallyExcludedPaths, setManuallyExcludedPaths] = useState<string[]>(cached?.manuallyExcludedPaths ?? []);
  const [manuallyIncludedPaths, setManuallyIncludedPaths] = useState<string[]>(cached?.manuallyIncludedPaths ?? []);
  const [messageOverrides, setMessageOverrides] = useState<Record<string, string>>(cached?.messageOverrides ?? {});
  useEffect(() => { windowCommitDrafts.set(draftKey, { manuallyExcludedPaths, manuallyIncludedPaths, messageOverrides }); }, [draftKey, manuallyExcludedPaths, manuallyIncludedPaths, messageOverrides]);
  const draft = useMemo(() => applyCommitPlanAdjustments(baseDraft, {
    manuallyExcludedPaths,
    manuallyIncludedPaths,
    messageOverrides,
  }), [baseDraft, manuallyExcludedPaths, manuallyIncludedPaths, messageOverrides]);
  const filesByPath = useMemo(() => new Map(data.reviewSession.reviewFiles.map((file) => [file.path, file])), [data.reviewSession.reviewFiles]);

  function includeFile(path: string) {
    setManuallyIncludedPaths((current) => addUnique(current, path));
    setManuallyExcludedPaths((current) => current.filter((item) => item !== path));
  }

  function excludeFile(path: string) {
    setManuallyExcludedPaths((current) => addUnique(current, path));
    setManuallyIncludedPaths((current) => current.filter((item) => item !== path));
  }

  function changeMessage(proposalId: string, message: string) {
    setMessageOverrides((current) => ({ ...current, [proposalId]: message }));
  }

  function selectProposalFile(proposalId: string, file: ReviewFile) {
    onSelectCommitProposal(proposalId, file.path);
    onSelectFile(file);
  }

  return (
    <aside className="workspace-scrollbar h-full min-h-0 overflow-auto bg-background p-5 text-sm">
      <div className="mb-4 flex items-center gap-2">
        <GitCommitHorizontal className="h-4 w-4 text-accent" />
        <h2 className="text-base font-semibold">{text.workspace.changes.commitPanel}</h2>
        <StatusBadge dot={false} tone={commitPlanSource === "rust" ? "success" : "warning"}>
          {commitPlanStatus === "loading"
            ? text.workspace.changes.basePlanLoading
            : commitPlanSource === "rust"
              ? text.workspace.changes.basePlanRust
              : text.workspace.changes.basePlanFallback}
        </StatusBadge>
      </div>
      {commitPlanError ? <p className="mb-4 rounded-md border border-warning/40 bg-warning-soft p-2 text-warning" role="alert">{commitPlanError.message}</p> : null}
      <section className="mb-5 border-t border-border pt-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="font-semibold">{text.workspace.changes.commitProposals}</h3>
          <Button onClick={() => copyText(commitPlanCommands(draft), onPreview, text)} size="sm" variant="outline"><Copy className="h-3.5 w-3.5" />{text.workspace.changes.allCommands}</Button>
        </div>
        <div className="mb-3 grid grid-cols-2 gap-2 rounded-md border border-border bg-subtle p-2 font-mono text-muted-foreground">
          <span>{stats.total} {text.review.files}</span>
          <span><span className="text-success">+{stats.additions}</span> <span className="text-danger">-{stats.deletions}</span></span>
          <span>{draft.proposals.reduce((count, proposal) => count + proposal.files.length, 0)} {text.commitRail.included}</span>
          <span>{draft.excludedFiles.length} {text.commitRail.excluded}</span>
        </div>
        <div className="space-y-3">
          {!draft.proposals.length ? <EmptyState title={text.empty.noCommit} /> : null}
          {draft.proposals.map((proposal) => (
            <CommitProposalCard
              filesByPath={filesByPath}
              key={proposal.id}
              proposal={proposal}
              selected={selectedCommitProposalId === proposal.id}
              text={text}
              turns={data.reviewSession.turns}
              onCopy={onPreview}
              onExcludeFile={excludeFile}
              onMessageChange={changeMessage}
              onOpenSourceTurn={onOpenSourceTurn}
              onSelectFile={(file) => selectProposalFile(proposal.id, file)}
            />
          ))}
        </div>
      </section>
      <GitBindingPanel branches={data.gitVisualization?.branches} className="mb-4" compact session={data.reviewSession} text={text} />
      <section className="mb-5 border-t border-border pt-4">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-semibold">{text.insight.aiSummary}</span>
          <StatusBadge tone={riskTone(data.reviewSession.riskAssessment.level)}>{riskLabelText(data.reviewSession.riskAssessment.level, text)}</StatusBadge>
        </div>
        {(data.reviewSession.summary?.mainChanges ?? [text.empty.noSummary]).slice(0, 3).map((item) => <p className="leading-5 text-muted-foreground" key={item}>- {item}</p>)}
      </section>
      {data.commit ? (
        <section className="mb-5 border-t border-border pt-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="font-semibold">{text.workspace.changes.aiEnhancement}</h3>
            <StatusBadge dot={false} tone="warning">Inferred</StatusBadge>
          </div>
          <p className="font-mono text-foreground">{data.commit.message}</p>
          <p className="mt-2 leading-5 text-muted-foreground">{text.workspace.changes.aiEnhancementDescription}</p>
        </section>
      ) : null}
      <section className="mb-5 border-t border-border pt-4">
        <h3 className="mb-2 font-semibold">{copy.planChecks}</h3>
        {data.reviewSession.riskAssessment.suggestedVerification.map((item) => <p className="leading-5 text-muted-foreground" key={item}>- {item}</p>)}
        {!data.reviewSession.riskAssessment.suggestedVerification.length ? <p className="text-muted-foreground">{text.workspace.state.noTests}</p> : null}
      </section>
      <section className="mb-5 border-t border-border pt-4">
        <h3 className="mb-2 font-semibold">{text.workspace.changes.risks}</h3>
        {data.reviewSession.riskAssessment.reasons.map((item) => <p className="leading-5 text-muted-foreground" key={`${item.type}-${item.message}`}>- {item.message}</p>)}
        {!data.reviewSession.riskAssessment.reasons.length ? <p className="text-muted-foreground">{text.workspace.state.noRisk}</p> : null}
      </section>
      <ExcludedFilesSection draft={draft} filesByPath={filesByPath} text={text} onIncludeFile={includeFile} />
    </aside>
  );
}

function CommitProposalCard({
  filesByPath,
  proposal,
  selected,
  text,
  turns,
  onCopy,
  onExcludeFile,
  onMessageChange,
  onOpenSourceTurn,
  onSelectFile,
}: {
  filesByPath: Map<string, ReviewFile>;
  proposal: CommitProposal;
  selected?: boolean;
  text: V2Copy;
  turns: V2Data["reviewSession"]["turns"];
  onCopy: (message: string) => void;
  onExcludeFile: (path: string) => void;
  onMessageChange: (proposalId: string, message: string) => void;
  onOpenSourceTurn: (turnId: string, file: FileChange) => void;
  onSelectFile: (file: ReviewFile) => void;
}) {
  const firstFile = proposal.files.map((path) => filesByPath.get(path)).find(Boolean);
  return (
    <article className={cn("rounded-md border bg-panel p-3", selected ? "border-border bg-selected border-l-2 border-l-accent" : "border-border")}>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <StatusBadge tone={proposalTypeTone(proposal.type)}>{proposal.type}</StatusBadge>
        <StatusBadge dot={false} tone={confidenceTone(proposal.confidence)}>{proposal.confidence}</StatusBadge>
        <StatusBadge dot={false} tone={evidenceTone(proposal.evidenceLevel)}>{evidenceLabel(proposal.evidenceLevel)}</StatusBadge>
      </div>
      <textarea
        className="mb-2 min-h-14 w-full resize-none rounded-md border border-border bg-background p-2 font-mono text-xs outline-none focus:ring-2 focus:ring-accent"
        onChange={(event) => onMessageChange(proposal.id, event.target.value)}
        value={proposal.message}
      />
      <p className="mb-2 leading-5 text-muted-foreground">{proposal.reason}</p>
      <SourceTurnLine anchorFile={firstFile} sourceTurnIds={proposal.sourceTurnIds} text={text} turns={turns} onOpenSourceTurn={onOpenSourceTurn} />
      <div className="mt-2 space-y-1">
        {proposal.files.map((path) => (
          <ProposalFileRow file={filesByPath.get(path)} key={path} path={path} text={text} onExclude={() => onExcludeFile(path)} onSelectFile={onSelectFile} />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Button onClick={() => copyText(proposal.message, onCopy, text)} size="sm" variant="outline">{text.review.copy}</Button>
        <Button onClick={() => copyText(commitProposalText(proposal), onCopy, text)} size="sm" variant="outline">{text.workspace.changes.copyPlan}</Button>
        <Button onClick={() => copyText(commitProposalCommands(proposal), onCopy, text)} size="sm" variant="outline">{text.workspace.changes.commands}</Button>
      </div>
    </article>
  );
}

function ProposalFileRow({ file, path, text, onExclude, onSelectFile }: { file?: ReviewFile; path: string; text: V2Copy; onExclude: () => void; onSelectFile: (file: ReviewFile) => void }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 rounded bg-subtle px-2 py-1.5">
      <button className="truncate text-left font-mono text-[11px] text-foreground hover:text-accent" disabled={!file} onClick={() => file && onSelectFile(file)} type="button">{path}</button>
      {file ? <span className="font-mono text-[11px]"><span className="text-success">+{file.additions}</span> <span className="text-danger">-{file.deletions}</span></span> : null}
      <Button onClick={onExclude} size="sm" variant="ghost">{text.commitRail.excluded}</Button>
    </div>
  );
}

function ExcludedFilesSection({ draft, filesByPath, text, onIncludeFile }: { draft: CommitPlanDraft; filesByPath: Map<string, ReviewFile>; text: V2Copy; onIncludeFile: (path: string) => void }) {
  return (
    <section className="rounded-lg border border-border bg-background p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-semibold">{text.commitRail.excluded}</h3>
        <StatusBadge dot={false} tone={draft.excludedFiles.length ? "warning" : "success"}>{draft.excludedFiles.length}</StatusBadge>
      </div>
      {!draft.excludedFiles.length ? <p className="text-muted-foreground">{text.workspace.state.noRisk}</p> : null}
      <div className="space-y-2">
        {draft.excludedFiles.map((file) => (
          <ExcludedFileRow file={file} key={file.path} reviewFile={filesByPath.get(file.path)} text={text} onIncludeFile={onIncludeFile} />
        ))}
      </div>
    </section>
  );
}

function ExcludedFileRow({ file, reviewFile, text, onIncludeFile }: { file: ExcludedFileProposal; reviewFile?: ReviewFile; text: V2Copy; onIncludeFile: (path: string) => void }) {
  return (
    <div className="rounded-md border border-border bg-panel p-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="min-w-0 truncate font-mono text-[11px] text-foreground">{file.path}</span>
        <StatusBadge className="h-5 px-1.5 text-[11px]" dot={false} tone={evidenceTone(file.evidenceLevel)}>{evidenceLabel(file.evidenceLevel)}</StatusBadge>
      </div>
      <p className="mb-2 leading-5 text-muted-foreground">{file.reason}</p>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] text-muted-foreground">
          <span className="text-success">+{reviewFile?.additions ?? 0}</span> <span className="text-danger">-{reviewFile?.deletions ?? 0}</span>
        </span>
        <Button onClick={() => onIncludeFile(file.path)} size="sm" variant="outline">{text.workspace.changes.include}</Button>
      </div>
    </div>
  );
}

function SourceTurnLine({
  anchorFile,
  sourceTurnIds,
  text,
  turns,
  onOpenSourceTurn,
}: {
  anchorFile?: ReviewFile;
  sourceTurnIds: string[];
  text: V2Copy;
  turns: V2Data["reviewSession"]["turns"];
  onOpenSourceTurn: (turnId: string, file: FileChange) => void;
}) {
  if (!sourceTurnIds.length) return <p className="text-[11px] text-muted-foreground">{text.workspace.changes.sourceCurrentScan}</p>;
  return (
    <div className="flex flex-wrap gap-1 text-[11px] text-muted-foreground">
      <span>{text.workspace.changes.source}</span>
      {sourceTurnIds.map((id) => {
        const turn = turns.find((item) => item.id === id);
        return (
          <button
            className="rounded border border-accent/30 bg-accent-soft px-1.5 py-0.5 text-accent hover:border-accent hover:bg-accent/15"
            disabled={!anchorFile}
            key={id}
            onClick={() => anchorFile && onOpenSourceTurn(id, anchorFile)}
            type="button"
          >
            Turn {turn?.index ?? id}
          </button>
        );
      })}
    </div>
  );
}

function diffButton(active: boolean) {
  return cn("h-7 rounded px-3", active ? "bg-muted text-foreground" : "text-muted-foreground");
}

function addUnique(items: string[], item: string) {
  return items.includes(item) ? items : [...items, item];
}

function proposalTypeTone(type: CommitProposal["type"]): StatusTone {
  if (type === "feat") return "primary";
  if (type === "fix") return "warning";
  if (type === "test") return "success";
  if (type === "docs") return "purple";
  return "neutral";
}

function confidenceTone(confidence: CommitProposalConfidence): StatusTone {
  if (confidence === "high") return "success";
  if (confidence === "medium") return "warning";
  return "muted";
}

function evidenceTone(level: EvidenceLevel): StatusTone {
  if (level === "known" || level === "captured") return "success";
  if (level === "assigned") return "primary";
  if (level === "inferred") return "warning";
  return "muted";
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
