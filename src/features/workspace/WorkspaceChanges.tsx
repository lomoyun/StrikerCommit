import { FileClock, FileCode2, GitCommitHorizontal, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../components/ui/Button";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { FileChange } from "../../types/contracts";
import type { ReviewFile } from "../../types/reviewSession";
import { ScopedDiffPane } from "./V2ScopedDiffPane";
import {
  fileStats,
  fileStatusCode,
  fileStatusTone,
  riskTone,
  sourceTurnsForFile,
} from "./workspaceSelectors";
import type { ReviewDiffMode, V2Data } from "./v2Model";

interface WorkspaceChangesProps {
  data: V2Data;
  diffMode: ReviewDiffMode;
  selectedTurnId: string;
  text: V2Copy;
  onDiffModeChange: (mode: ReviewDiffMode) => void;
  onPreview: (message: string) => void;
  onSelectFile: (change: FileChange) => void;
}

export function WorkspaceChanges(props: WorkspaceChangesProps) {
  const [query, setQuery] = useState("");
  const files = props.data.reviewSession.reviewFiles;
  const selectedTurn = props.data.reviewSession.turns.find((turn) => turn.id === props.selectedTurnId) ?? null;
  const visibleFiles = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return files.filter((file) => !normalized || file.path.toLowerCase().includes(normalized));
  }, [files, query]);

  return (
    <section className="grid h-full min-h-0 grid-cols-[320px_minmax(0,1fr)_340px] bg-background">
      <ChangeFileTree
        data={props.data}
        files={visibleFiles}
        query={query}
        text={props.text}
        onQueryChange={setQuery}
        onSelectFile={props.onSelectFile}
      />
      <div className="grid h-full min-h-0 grid-rows-[38px_minmax(0,1fr)] overflow-hidden border-r border-border">
        <ChangesToolbar diffMode={props.diffMode} fileCount={visibleFiles.length} stats={fileStats(visibleFiles)} text={props.text} onDiffModeChange={props.onDiffModeChange} />
        <ScopedDiffPane
          data={props.data}
          diffMode={props.diffMode}
          files={visibleFiles}
          selectedTurn={selectedTurn}
          text={props.text}
          onPreview={props.onPreview}
          onSelectFile={props.onSelectFile}
        />
      </div>
      <CommitPanel data={props.data} text={props.text} onPreview={props.onPreview} />
    </section>
  );
}

function ChangeFileTree({
  data,
  files,
  query,
  text,
  onQueryChange,
  onSelectFile,
}: {
  data: V2Data;
  files: ReviewFile[];
  query: string;
  text: V2Copy;
  onQueryChange: (query: string) => void;
  onSelectFile: (change: FileChange) => void;
}) {
  const groups = [
    { id: "unstaged", title: text.workspace.changes.unstaged, files: files.filter((file) => file.status !== "untracked") },
    { id: "untracked", title: text.workspace.changes.untracked, files: files.filter((file) => file.status === "untracked") },
    { id: "conflicts", title: text.workspace.changes.conflicts, files: [] as ReviewFile[] },
  ];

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
          <section className="mb-4" key={group.id}>
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-foreground">{group.title}</span>
              <span className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground">{group.files.length}</span>
            </div>
            <div className="space-y-1">
              {group.files.map((file) => (
                <FileTreeItem data={data} file={file} key={file.path} text={text} onSelect={() => onSelectFile(file)} />
              ))}
              {!group.files.length ? <div className="rounded-md border border-border bg-background px-3 py-2 text-xs text-muted-foreground">{text.drawer.empty}</div> : null}
            </div>
          </section>
        ))}
      </div>
    </aside>
  );
}

function FileTreeItem({ data, file, text, onSelect }: { data: V2Data; file: ReviewFile; text: V2Copy; onSelect: () => void }) {
  const turns = sourceTurnsForFile(data.reviewSession.turns, file.path);
  return (
    <button className="w-full rounded-lg border border-border bg-background p-2 text-left text-xs hover:bg-muted" onClick={onSelect} type="button">
      <div className="flex items-center justify-between gap-2">
        <span className="min-w-0 truncate font-mono text-foreground">{file.path}</span>
        <StatusBadge className="h-5 px-1.5 text-[11px]" dot={false} tone={fileStatusTone(file.status)}>{fileStatusCode(file.status)}</StatusBadge>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 text-muted-foreground">
        <span className="inline-flex min-w-0 items-center gap-1">
          <FileClock className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{turns.length ? `Turn ${turns.map((turn) => turn.index).join(", ")}` : text.workspace.changes.sourceTurn}</span>
        </span>
        <span><span className="text-success">+{file.additions}</span> <span className="text-danger">-{file.deletions}</span></span>
      </div>
    </button>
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
        <span>{fileCount} {text.review.files}</span>
        <span><span className="text-success">+{stats.additions}</span> <span className="text-danger">-{stats.deletions}</span></span>
      </div>
      <div className="inline-flex rounded-md border border-border bg-background p-0.5">
        <button className={diffButton(diffMode === "unified")} onClick={() => onDiffModeChange("unified")} type="button">{text.review.unified}</button>
        <button className={diffButton(diffMode === "sideBySide")} onClick={() => onDiffModeChange("sideBySide")} type="button">{text.review.sideBySide}</button>
      </div>
    </div>
  );
}

function CommitPanel({ data, text, onPreview }: { data: V2Data; text: V2Copy; onPreview: (message: string) => void }) {
  const plan = data.reviewSession.commitPlan;
  const stats = fileStats(data.reviewSession.reviewFiles);
  return (
    <aside className="workspace-scrollbar h-full min-h-0 overflow-auto bg-panel p-4 text-xs">
      <div className="mb-4 flex items-center gap-2">
        <GitCommitHorizontal className="h-4 w-4 text-accent" />
        <h2 className="text-base font-semibold">{text.workspace.changes.commitPanel}</h2>
      </div>
      <section className="mb-4 rounded-lg border border-border bg-background p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-semibold">{text.insight.aiSummary}</span>
          <StatusBadge tone={riskTone(data.reviewSession.riskAssessment.level)}>{data.riskLabel}</StatusBadge>
        </div>
        {(data.reviewSession.summary?.mainChanges ?? [text.empty.noSummary]).slice(0, 3).map((item) => <p className="leading-5 text-muted-foreground" key={item}>- {item}</p>)}
      </section>
      <section className="mb-4 rounded-lg border border-border bg-background p-3">
        <h3 className="mb-2 font-semibold">{text.workspace.changes.tests}</h3>
        {data.reviewSession.riskAssessment.suggestedVerification.map((item) => <p className="leading-5 text-muted-foreground" key={item}>- {item}</p>)}
        {!data.reviewSession.riskAssessment.suggestedVerification.length ? <p className="text-muted-foreground">{text.workspace.state.noTests}</p> : null}
      </section>
      <section className="mb-4 rounded-lg border border-border bg-background p-3">
        <h3 className="mb-2 font-semibold">{text.workspace.changes.risks}</h3>
        {data.reviewSession.riskAssessment.reasons.map((item) => <p className="leading-5 text-muted-foreground" key={`${item.type}-${item.message}`}>- {item.message}</p>)}
        {!data.reviewSession.riskAssessment.reasons.length ? <p className="text-muted-foreground">{text.workspace.state.noRisk}</p> : null}
      </section>
      <section className="rounded-lg border border-border bg-background p-3">
        <h3 className="mb-2 font-semibold">{text.workspace.changes.message}</h3>
        <textarea className="min-h-20 w-full resize-none rounded-md border border-border bg-panel p-2 font-mono text-xs outline-none focus:ring-2 focus:ring-accent" readOnly value={plan.message || text.empty.noCommit} />
        <div className="mt-3 grid grid-cols-2 gap-2 rounded-md border border-border bg-subtle p-2 text-muted-foreground">
          <span>{stats.total} {text.review.files}</span>
          <span><span className="text-success">+{stats.additions}</span> <span className="text-danger">-{stats.deletions}</span></span>
          <span>{plan.recommendedFiles.length} {text.commitRail.included}</span>
          <span>{plan.excludedFiles.length} {text.commitRail.excluded}</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button onClick={() => onPreview(text.danger.commit)} size="sm">{text.actions.preview}</Button>
          <Button onClick={() => copyText(plan.message, onPreview)} size="sm" variant="outline">{text.review.copy}</Button>
        </div>
      </section>
    </aside>
  );
}

function diffButton(active: boolean) {
  return cn("h-7 rounded px-3", active ? "bg-muted text-foreground" : "text-muted-foreground");
}

async function copyText(value: string, onPreview: (message: string) => void) {
  if (!value) {
    onPreview("Nothing to copy");
    return;
  }
  try {
    await window.navigator.clipboard.writeText(value);
    onPreview("Copied");
  } catch {
    onPreview("Clipboard is unavailable in this runtime");
  }
}
