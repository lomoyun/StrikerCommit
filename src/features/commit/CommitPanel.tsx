import { CheckCircle2 } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/Button";
import type { AppCopy } from "../../lib/i18n/copy";
import type { CommitSuggestion } from "../../types/contracts";

interface CommitPanelProps {
  error: string | null;
  onGenerate: () => Promise<CommitSuggestion | null>;
  repositoryPath: string;
  result: CommitSuggestion | null;
  status: string;
  text: AppCopy["commit"];
}

export function CommitPanel({ error, onGenerate, repositoryPath, result, status, text }: CommitPanelProps) {
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (result?.message) {
      setMessage(result.message);
    }
  }, [result]);

  return (
    <>
      <div className="min-w-0 overflow-auto p-3 text-sm">
        <div className="mb-2 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">{text.title}</h2>
            <p className="text-xs text-muted-foreground">{text.subtitle}</p>
          </div>
          <Button disabled={!repositoryPath.trim() || status === "loading"} onClick={() => void onGenerate()} size="sm">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {status === "loading" ? text.suggesting : text.suggest}
          </Button>
        </div>
        {error ? <p className="text-xs text-amber-600">{error}</p> : null}
        <div className="grid grid-cols-[160px_minmax(0,1fr)] gap-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-muted-foreground">{text.type}</label>
            <div className="rounded-md border border-border bg-background px-2 py-1.5">{result?.type ?? text.idle}</div>
          </div>
          <div>
            <label className="mb-1 block font-medium text-muted-foreground">{text.message}</label>
            <input
              className="w-full rounded-md border border-border bg-background px-2 py-1.5 outline-none focus:ring-2 focus:ring-accent"
              onChange={(event) => setMessage(event.target.value)}
              placeholder={text.messagePlaceholder}
              value={message}
            />
          </div>
        </div>
      </div>
      <div className="border-l border-border p-3 text-xs">
        <h3 className="mb-1 font-medium">{text.preview}</h3>
        <p className="mb-2 line-clamp-2 text-muted-foreground">{message || text.emptyMessage}</p>
        {result?.splitSuggestions.length ? (
          <ul className="space-y-1 text-muted-foreground">
            {result.splitSuggestions.map((item) => (
              <li className="line-clamp-2" key={item}>
                {item}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{text.splitEmpty}</p>
        )}
      </div>
    </>
  );
}
