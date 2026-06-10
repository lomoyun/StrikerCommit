import { AlertTriangle, CheckCircle2, FileTerminal, MessageSquareText, Shield, Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/formatting/cn";
import type { CleanupSuggestion, RepositoryStatus, SummaryResult } from "../../types/contracts";
import { useCleanup } from "../cleanup/useCleanup";
import { useSummary } from "../summary/useSummary";

const tabs = [
  { id: "terminal", label: "Terminal", icon: FileTerminal },
  { id: "summary", label: "Summary", icon: MessageSquareText },
  { id: "cleanup", label: "Cleanup", icon: Trash2 },
  { id: "commit", label: "Commit", icon: CheckCircle2 },
  { id: "risk", label: "Risk", icon: Shield },
];

interface BottomPanelProps {
  repositoryPath: string;
  repositoryStatus: RepositoryStatus | null;
}

export function BottomPanel({ repositoryPath, repositoryStatus }: BottomPanelProps) {
  const [activeTab, setActiveTab] = useState("summary");
  const [deletePreviewPath, setDeletePreviewPath] = useState<string | null>(null);
  const cleanup = useCleanup();
  const summary = useSummary();
  const canGenerateSummary = Boolean(repositoryPath.trim());

  return (
    <section className="h-44 border-t border-border bg-panel">
      <div className="flex h-9 items-center border-b border-border px-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground transition-colors",
              activeTab === tab.id && "bg-muted text-foreground",
            )}
            onClick={() => setActiveTab(tab.id)}
            type="button"
          >
            <tab.icon className="h-3.5 w-3.5" />
            {tab.label}
          </button>
        ))}
      </div>
      <div className="grid h-[139px] grid-cols-[1fr_280px] gap-0">
        {activeTab === "summary" ? (
          <SummaryPanel
            canGenerate={canGenerateSummary}
            changedFiles={repositoryStatus?.changes.length ?? 0}
            error={summary.error?.message ?? null}
            onGenerate={() => void summary.refresh(repositoryPath)}
            result={summary.data}
            status={summary.status}
          />
        ) : activeTab === "cleanup" ? (
          <CleanupPanel
            deletePreviewPath={deletePreviewPath}
            error={cleanup.error?.message ?? null}
            onAnalyze={() => void cleanup.refresh(repositoryPath)}
            onPreviewDelete={setDeletePreviewPath}
            repositoryPath={repositoryPath}
            suggestions={cleanup.data}
            status={cleanup.status}
          />
        ) : (
          <PlaceholderPanel activeTab={activeTab} repositoryStatus={repositoryStatus} />
        )}
      </div>
    </section>
  );
}

interface CleanupPanelProps {
  deletePreviewPath: string | null;
  error: string | null;
  onAnalyze: () => void;
  onPreviewDelete: (path: string | null) => void;
  repositoryPath: string;
  suggestions: CleanupSuggestion[];
  status: string;
}

function CleanupPanel({
  deletePreviewPath,
  error,
  onAnalyze,
  onPreviewDelete,
  repositoryPath,
  suggestions,
  status,
}: CleanupPanelProps) {
  return (
    <>
      <div className="min-w-0 overflow-auto p-3 text-sm">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Cleanup</h2>
            <p className="text-xs text-muted-foreground">{suggestions.length} candidates in current workspace</p>
          </div>
          <Button disabled={!repositoryPath.trim() || status === "loading"} onClick={onAnalyze} size="sm">
            <Trash2 className="h-3.5 w-3.5" />
            {status === "loading" ? "Analyzing" : "Analyze"}
          </Button>
        </div>
        {error ? <p className="text-xs text-amber-600">{error}</p> : null}
        {suggestions.length ? (
          <div className="grid grid-cols-2 gap-2 text-xs">
            {suggestions.slice(0, 6).map((suggestion) => (
              <CleanupCandidate key={suggestion.path} onPreviewDelete={onPreviewDelete} suggestion={suggestion} />
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">No cleanup candidates analyzed yet.</p>
        )}
      </div>
      <div className="border-l border-border p-3 text-xs">
        {deletePreviewPath ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-medium text-amber-600">
              <AlertTriangle className="h-3.5 w-3.5" />
              Delete requires confirmation
            </div>
            <p className="break-all text-muted-foreground">{deletePreviewPath}</p>
            <Button onClick={() => onPreviewDelete(null)} size="sm" variant="outline">
              Close preview
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground">Delete suggestions are preview-only in this MVP.</p>
        )}
      </div>
    </>
  );
}

function CleanupCandidate({
  onPreviewDelete,
  suggestion,
}: {
  onPreviewDelete: (path: string) => void;
  suggestion: CleanupSuggestion;
}) {
  return (
    <div className="min-w-0 rounded-md border border-border bg-background p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-medium">{suggestion.path}</span>
        <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-muted-foreground">{suggestion.action}</span>
      </div>
      <p className="mt-1 line-clamp-1 text-muted-foreground">
        {suggestion.category} - {suggestion.reason}
      </p>
      {suggestion.action === "delete" ? (
        <Button className="mt-2" onClick={() => onPreviewDelete(suggestion.path)} size="sm" variant="outline">
          Preview delete
        </Button>
      ) : null}
    </div>
  );
}

interface SummaryPanelProps {
  canGenerate: boolean;
  changedFiles: number;
  error: string | null;
  onGenerate: () => void;
  result: SummaryResult | null;
  status: string;
}

function SummaryPanel({ canGenerate, changedFiles, error, onGenerate, result, status }: SummaryPanelProps) {
  return (
    <>
      <div className="min-w-0 overflow-auto p-3 text-sm">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Summary</h2>
            <p className="text-xs text-muted-foreground">{changedFiles} changed files in current workspace</p>
          </div>
          <Button disabled={!canGenerate || status === "loading"} onClick={onGenerate} size="sm">
            <MessageSquareText className="h-3.5 w-3.5" />
            {status === "loading" ? "Generating" : "Generate"}
          </Button>
        </div>
        {error ? <p className="text-xs text-amber-600">{error}</p> : null}
        {result ? (
          <div className="grid grid-cols-3 gap-3 text-xs">
            <SummaryList items={result.mainChanges} title="Main changes" />
            <SummaryList items={result.possibleImpact} title="Impact" />
            <SummaryList items={result.suggestedVerification} title="Verify" />
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Generate a local-first summary for the selected repository.</p>
        )}
      </div>
      <div className="border-l border-border p-3 text-xs">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="font-medium">Mode</span>
          <span className="rounded-sm bg-muted px-1.5 py-0.5 text-muted-foreground">{result?.mode ?? "idle"}</span>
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
          <p className="text-muted-foreground">AI provider warnings and rule fallback details appear here.</p>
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

function PlaceholderPanel({
  activeTab,
  repositoryStatus,
}: {
  activeTab: string;
  repositoryStatus: RepositoryStatus | null;
}) {
  return (
    <>
      <div className="p-3 text-sm">
        <h2 className="font-semibold capitalize">{activeTab}</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          This panel is ready for the next MVP task to connect live workspace data.
        </p>
      </div>
      <div className="border-l border-border p-3 text-xs text-muted-foreground">
        {repositoryStatus ? `${repositoryStatus.changes.length} changes available` : "No repository selected"}
      </div>
    </>
  );
}
