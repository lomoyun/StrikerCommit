import type { ReactNode } from "react";
import { Copy, ExternalLink, FileCode2, LocateFixed, SplitSquareHorizontal } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AsyncStatus, FileChange, FileDiff, SessionTurn } from "../../types/contracts";
import type { ReviewFile } from "../../types/reviewSession";
import { buildSideBySideRows, lineBg, lineColor } from "./diffPresentation";
import { diffSnapshotForPath, progressiveLoadState } from "./progressiveLoadingModel";
import { diffForScope, diffSnapshotSource, displayLinesForDiff, visibleDiffSnapshotWarning } from "./scopedDiffModel";
import { fileStatusCode, fileStatusTone } from "./workspaceSelectors";
import type { ReviewDiffMode, V2Data } from "./v2Model";

interface ScopedDiffPaneProps {
  data: V2Data;
  diffMode: ReviewDiffMode;
  files: ReviewFile[];
  selectedFilePath?: string | null;
  selectedTurn: SessionTurn | null;
  sessionDiff?: FileDiff | null;
  sessionDiffError?: string | null;
  sessionDiffStatus?: AsyncStatus;
  text: V2Copy;
  onPreview: (message: string) => void;
  onRetryDiff?: () => void;
  onSelectFile: (change: FileChange) => void;
}

export function ScopedDiffPane(props: ScopedDiffPaneProps) {
  const selectedDiff = props.sessionDiff ?? diffForScope(props.data.selectedDiff, props.files, props.selectedTurn, props.selectedFilePath);
  const lines = displayLinesForDiff(selectedDiff, props.text.review.noDiff);
  const selectedFile = props.files.find((file) => file.path === (props.selectedFilePath ?? selectedDiff?.path)) ?? props.files[0];
  const source = diffSnapshotSource(props.selectedTurn, selectedFile?.path);
  const diffLoadState = progressiveLoadState({
    payload: props.sessionDiff,
    snapshot: diffSnapshotForPath(props.selectedTurn, selectedFile?.path),
    status: props.sessionDiffStatus,
  });
  const warning = diffLoadState.kind === "skipped" ? visibleDiffSnapshotWarning(props.selectedTurn, selectedFile?.path, props.sessionDiff) : undefined;
  const diffText = selectedDiff ? lines.join("\n") : "";

  return (
    <div className="grid h-full min-h-0 grid-rows-[auto_auto_minmax(0,1fr)] overflow-hidden bg-background text-xs text-foreground">
      <DiffHeader
        diffText={diffText}
        file={selectedFile}
        selectedTurn={props.selectedTurn}
        source={source}
        text={props.text}
        onPreview={props.onPreview}
      />
      <ScopedFileStrip files={props.files} selectedPath={selectedFile?.path} onSelectFile={props.onSelectFile} />
      <div className="workspace-scrollbar relative min-h-0 overflow-auto p-3 font-mono">
        {props.sessionDiffStatus === "loading" ? <DiffLoadingState text={props.text} /> : null}
        {props.sessionDiffError ? (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-md border border-danger/30 bg-danger-soft px-2 py-1 text-[11px] text-danger">
            <span className="min-w-0 truncate">{props.sessionDiffError}</span>
            {props.onRetryDiff ? (
              <button className="shrink-0 rounded border border-current/30 px-1.5 py-0.5 hover:bg-danger-soft" onClick={props.onRetryDiff} type="button">
                {props.text.workspace.state.retry}
              </button>
            ) : null}
          </div>
        ) : null}
        {warning ? (
          <div className="mb-2 rounded-md border border-warning/30 bg-warning-soft px-2 py-1 text-[11px] text-warning">
            {warning}
          </div>
        ) : null}
        {!selectedDiff && props.selectedTurn && diffLoadState.kind !== "idle" && diffLoadState.kind !== "skipped" ? (
          <div className="mb-2 rounded-md border border-border bg-panel px-2 py-1 text-[11px] text-muted-foreground">
            {props.text.review.diffOutsideTurn.replace("{index}", String(props.selectedTurn.index))}
          </div>
        ) : null}
        {!props.files.length ? (
          <EmptyState title={props.text.workspace.state.noDiff} />
        ) : props.sessionDiffStatus === "loading" && !selectedDiff ? (
          <EmptyState title={props.text.review.loadingDiff} />
        ) : !selectedDiff ? (
          <EmptyState
            action={props.onRetryDiff ? <LoadDiffButton onClick={props.onRetryDiff} text={props.text} /> : null}
            description={selectedFile?.path}
            title={props.text.review.clickToLoadDiff}
          />
        ) : props.diffMode === "sideBySide" ? (
          <SideBySideDiff lines={lines} text={props.text} />
        ) : (
          <UnifiedDiff lines={lines} />
        )}
      </div>
    </div>
  );
}

function LoadDiffButton({ onClick, text }: { onClick: () => void; text: V2Copy }) {
  return (
    <button className="rounded-md border border-border bg-background px-3 py-1.5 text-xs text-foreground hover:bg-muted" onClick={onClick} type="button">
      {text.review.loadDiff}
    </button>
  );
}

function DiffLoadingState({ text }: { text: V2Copy }) {
  return (
    <div className="mb-2 space-y-1 rounded-md border border-border bg-muted px-2 py-2 text-[11px] text-muted-foreground">
      <div>{text.review.loadingSelectedDiff}</div>
      <div className="h-1.5 animate-pulse rounded bg-muted-foreground/20" />
      <div className="h-1.5 w-3/4 animate-pulse rounded bg-muted-foreground/20" />
    </div>
  );
}

function DiffHeader({
  diffText,
  file,
  onPreview,
  selectedTurn,
  source,
  text,
}: {
  diffText: string;
  file?: ReviewFile;
  onPreview: (message: string) => void;
  selectedTurn: SessionTurn | null;
  source?: string;
  text: V2Copy;
}) {
  return (
    <div className="flex h-11 items-center justify-between border-b border-border bg-panel px-3">
      <span className="inline-flex min-w-0 items-center gap-2 font-mono">
        <FileCode2 className="h-3.5 w-3.5 text-muted-foreground" />
        <span className="truncate">{file?.path ?? text.review.noDiff}</span>
        {file ? <StatusBadge className="h-5 px-1.5 text-[11px]" dot={false} tone={fileStatusTone(file.status)}>{fileStatusCode(file.status)}</StatusBadge> : null}
      </span>
      <span className="flex shrink-0 items-center gap-3">
        <span className="text-muted-foreground">
          {selectedTurn ? `Turn ${selectedTurn.index}` : text.review.sessionLabel}
          {source && source !== "skippedTooManyFiles" ? ` · ${source}` : ""}
        </span>
        <span className="font-mono"><span className="text-success">+{file?.additions ?? 0}</span> <span className="text-danger">-{file?.deletions ?? 0}</span></span>
        <DiffToolButton label={text.review.copy} onClick={() => copyToClipboard(file?.path ?? "", onPreview, text.review.copy, text)}><Copy className="h-3.5 w-3.5" /></DiffToolButton>
        <DiffToolButton label={text.review.copyDiff} onClick={() => copyToClipboard(diffText, onPreview, text.clipboard.diffCopied, text)}><SplitSquareHorizontal className="h-3.5 w-3.5" /></DiffToolButton>
        <DiffToolButton label={text.review.reveal} onClick={() => onPreview(text.review.previewOnly)}><LocateFixed className="h-3.5 w-3.5" /></DiffToolButton>
        <DiffToolButton label={text.review.open} onClick={() => onPreview(text.review.desktopOnly)}><ExternalLink className="h-3.5 w-3.5" /></DiffToolButton>
      </span>
    </div>
  );
}

function DiffToolButton({ children, label, onClick }: { children: ReactNode; label: string; onClick: () => void }) {
  return (
    <button className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground" onClick={onClick} title={label} type="button">
      {children}
    </button>
  );
}

function ScopedFileStrip({
  files,
  selectedPath,
  onSelectFile,
}: {
  files: ReviewFile[];
  selectedPath?: string;
  onSelectFile: (change: FileChange) => void;
}) {
  if (!files.length) return null;
  return (
    <div className="workspace-scrollbar flex h-10 gap-1 overflow-x-auto border-b border-border bg-subtle px-2 py-1">
      {files.map((file) => (
        <button
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-2 rounded-md border px-2 font-mono text-[11px]",
            selectedPath === file.path ? "border-border bg-selected text-foreground shadow-[inset_0_-2px_0_hsl(var(--accent))]" : "border-border bg-background text-muted-foreground hover:text-foreground",
          )}
          key={file.path}
          onClick={() => onSelectFile(file)}
          type="button"
        >
          <span>{shortPath(file.path)}</span>
          <span className="text-success">+{file.additions}</span>
          <span className="text-danger">-{file.deletions}</span>
        </button>
      ))}
    </div>
  );
}

function UnifiedDiff({ lines }: { lines: string[] }) {
  return (
    <div className="min-w-[720px]">
      {lines.map((line, index) => (
        <div className={cn("grid min-h-6 grid-cols-[48px_1fr] gap-3 border-l border-border px-3", lineBg(line))} key={`${index}-${line}`}>
          <span className="text-right text-muted-foreground">{220 + index}</span>
          <span className={cn("min-w-0 whitespace-pre", lineColor(line))}>{line}</span>
        </div>
      ))}
    </div>
  );
}

function SideBySideDiff({ lines, text }: { lines: string[]; text: V2Copy }) {
  const rows = buildSideBySideRows(lines);
  return (
    <div className="grid min-w-[760px] grid-cols-2 gap-3">
      <SideBySideColumn lines={rows.map((row) => row.before)} title={text.review.before} />
      <SideBySideColumn lines={rows.map((row) => row.after)} title={text.review.after} />
    </div>
  );
}

function SideBySideColumn({ lines, title }: { lines: string[]; title: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-2 border-b border-border pb-1 text-muted-foreground">{title}</div>
      {lines.map((line, index) => (
        <div className={cn("grid min-h-6 grid-cols-[48px_1fr] gap-3 border-l border-border px-3", lineBg(line))} key={`${title}-${index}-${line}`}>
          <span className="text-right text-muted-foreground">{line ? 220 + index : ""}</span>
          <span className={cn("min-w-0 truncate", lineColor(line))}>{line}</span>
        </div>
      ))}
    </div>
  );
}

function shortPath(path: string) {
  return path.split(/[\\/]/).pop() ?? path;
}

async function copyToClipboard(value: string, onPreview: (message: string) => void, successMessage: string, text: V2Copy) {
  if (!value) {
    onPreview(text.clipboard.nothing);
    return;
  }

  try {
    await window.navigator.clipboard.writeText(value);
    onPreview(successMessage);
  } catch {
    onPreview(text.clipboard.unavailable);
  }
}
