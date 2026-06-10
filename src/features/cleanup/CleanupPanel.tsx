import { AlertTriangle, Trash2 } from "lucide-react";
import { Button } from "../../components/ui/Button";
import type { AppCopy } from "../../lib/i18n/copy";
import type { CleanupSuggestion } from "../../types/contracts";

interface CleanupPanelProps {
  deletePreviewPath: string | null;
  error: string | null;
  onAnalyze: () => void;
  onPreviewDelete: (path: string | null) => void;
  repositoryPath: string;
  suggestions: CleanupSuggestion[];
  status: string;
  text: AppCopy["cleanup"];
}

export function CleanupPanel({
  deletePreviewPath,
  error,
  onAnalyze,
  onPreviewDelete,
  repositoryPath,
  suggestions,
  status,
  text,
}: CleanupPanelProps) {
  return (
    <>
      <div className="min-w-0 overflow-auto p-3 text-sm">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">{text.title}</h2>
            <p className="text-xs text-muted-foreground">{text.candidates(suggestions.length)}</p>
          </div>
          <Button disabled={!repositoryPath.trim() || status === "loading"} onClick={onAnalyze} size="sm">
            <Trash2 className="h-3.5 w-3.5" />
            {status === "loading" ? text.analyzing : text.analyze}
          </Button>
        </div>
        {error ? <p className="text-xs text-amber-600">{error}</p> : null}
        {suggestions.length ? (
          <div className="grid grid-cols-2 gap-2 text-xs">
            {suggestions.slice(0, 6).map((suggestion) => (
              <CleanupCandidate key={suggestion.path} onPreviewDelete={onPreviewDelete} suggestion={suggestion} text={text} />
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{text.empty}</p>
        )}
      </div>
      <div className="border-l border-border p-3 text-xs">
        {deletePreviewPath ? (
          <div className="space-y-2">
            <div className="flex items-center gap-2 font-medium text-amber-600">
              <AlertTriangle className="h-3.5 w-3.5" />
              {text.deleteRequiresConfirmation}
            </div>
            <p className="break-all text-muted-foreground">{deletePreviewPath}</p>
            <Button onClick={() => onPreviewDelete(null)} size="sm" variant="outline">
              {text.closePreview}
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground">{text.previewOnly}</p>
        )}
      </div>
    </>
  );
}

function CleanupCandidate({
  onPreviewDelete,
  suggestion,
  text,
}: {
  onPreviewDelete: (path: string) => void;
  suggestion: CleanupSuggestion;
  text: AppCopy["cleanup"];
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
          {text.previewDelete}
        </Button>
      ) : null}
    </div>
  );
}
