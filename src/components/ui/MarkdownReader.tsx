import { useEffect, useState, type ReactNode } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Copy, Check } from "lucide-react";
import { Button } from "./Button";
import { useVisualCopy } from "../../lib/i18n/visualCopy";

export function CopyTextButton({ text, label }: { text: string; label?: string }) {
  const copy = useVisualCopy();
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  useEffect(() => { setStatus("idle"); }, [text]);
  async function copyText() {
    try { await navigator.clipboard.writeText(text); setStatus("copied"); }
    catch { setStatus("error"); }
  }
  return <Button size="sm" variant="ghost" title={copy.copy} aria-label={label ?? copy.copy} onClick={() => void copyText()}>
    {status === "copied" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
    <span aria-live="polite" className="text-xs">{status === "copied" ? copy.copied : status === "error" ? copy.copyFailed : label ?? copy.copy}</span>
  </Button>;
}

function contentText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(contentText).join("");
  if (node && typeof node === "object" && "props" in node) return contentText((node.props as { children?: ReactNode }).children);
  return "";
}

export function MarkdownReader({ content }: { content: string }) {
  const copy = useVisualCopy();
  return <div className="reading-content" data-testid="markdown-reader">
    <Markdown remarkPlugins={[remarkGfm]} skipHtml components={{
      img: ({ alt }) => <span className="text-sm text-muted-foreground">[{copy.image}{alt ? `: ${alt}` : ""}]</span>,
      a: ({ children }) => <span className="text-accent underline underline-offset-2">{children}</span>,
      table: ({ children }) => <div className="workspace-scrollbar my-4 max-w-full overflow-x-auto"><table>{children}</table></div>,
      pre: ({ children }) => <div className="my-4 min-w-0 overflow-hidden rounded-lg border border-border bg-subtle">
        <div className="flex items-center justify-between border-b border-border px-3 py-1 text-xs text-muted-foreground"><span>{copy.code}</span><CopyTextButton text={contentText(children).replace(/\n$/, "")} /></div>
        <pre className="workspace-scrollbar">{children}</pre>
      </div>,
      input: ({ checked }) => <input type="checkbox" checked={Boolean(checked)} disabled aria-label={checked ? copy.completed : copy.pending} />,
    }}>{content}</Markdown>
  </div>;
}
