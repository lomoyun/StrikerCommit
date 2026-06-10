import { CheckCircle2, FileTerminal, MessageSquareText, Shield, Trash2 } from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/formatting/cn";
import type { AppCopy } from "../../lib/i18n/copy";
import type { RepositoryStatus } from "../../types/contracts";
import { CleanupPanel } from "../cleanup/CleanupPanel";
import { useCleanup } from "../cleanup/useCleanup";
import { CommitPanel } from "../commit/CommitPanel";
import { useCommitSuggestion } from "../commit/useCommitSuggestion";
import { SummaryPanel } from "../summary/SummaryPanel";
import { useSummary } from "../summary/useSummary";

const tabs: Array<{ id: keyof AppCopy["bottom"]["tabs"]; icon: typeof FileTerminal }> = [
  { id: "terminal", icon: FileTerminal },
  { id: "summary", icon: MessageSquareText },
  { id: "cleanup", icon: Trash2 },
  { id: "commit", icon: CheckCircle2 },
  { id: "risk", icon: Shield },
];

interface BottomPanelProps {
  repositoryPath: string;
  repositoryStatus: RepositoryStatus | null;
  panelText: AppCopy;
  text: AppCopy["bottom"];
}

export function BottomPanel({ repositoryPath, repositoryStatus, panelText, text }: BottomPanelProps) {
  const [activeTab, setActiveTab] = useState<keyof AppCopy["bottom"]["tabs"]>("summary");
  const [deletePreviewPath, setDeletePreviewPath] = useState<string | null>(null);
  const cleanup = useCleanup();
  const commit = useCommitSuggestion();
  const summary = useSummary();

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
            {text.tabs[tab.id]}
          </button>
        ))}
      </div>
      <div className="grid h-[139px] grid-cols-[1fr_280px] gap-0">
        {activeTab === "summary" ? (
          <SummaryPanel
            canGenerate={Boolean(repositoryPath.trim())}
            changedFiles={repositoryStatus?.changes.length ?? 0}
            error={summary.error?.message ?? null}
            onGenerate={() => void summary.refresh(repositoryPath)}
            result={summary.data}
            status={summary.status}
            text={panelText.summary}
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
            text={panelText.cleanup}
          />
        ) : activeTab === "commit" ? (
          <CommitPanel
            error={commit.error?.message ?? null}
            onGenerate={() => commit.refresh(repositoryPath)}
            repositoryPath={repositoryPath}
            result={commit.data}
            status={commit.status}
            text={panelText.commit}
          />
        ) : (
          <PlaceholderPanel activeTab={text.tabs[activeTab]} repositoryStatus={repositoryStatus} text={text} />
        )}
      </div>
    </section>
  );
}

function PlaceholderPanel({
  activeTab,
  repositoryStatus,
  text,
}: {
  activeTab: string;
  repositoryStatus: RepositoryStatus | null;
  text: AppCopy["bottom"];
}) {
  return (
    <>
      <div className="p-3 text-sm">
        <h2 className="font-semibold capitalize">{activeTab}</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {text.placeholder}
        </p>
      </div>
      <div className="border-l border-border p-3 text-xs text-muted-foreground">
        {repositoryStatus ? text.changesAvailable(repositoryStatus.changes.length) : text.noRepository}
      </div>
    </>
  );
}
