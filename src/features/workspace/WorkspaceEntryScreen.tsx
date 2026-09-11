import { AlertTriangle, Code2, Download, FolderOpen, Inbox, LoaderCircle, Moon, Play, RefreshCw, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../../components/ui/Button";
import type { Language } from "../../lib/i18n/copy";
import { languageLabels } from "../../lib/i18n/copy";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { ThemeMode } from "./v2Model";
import type { WorkspaceEntryState } from "./workspaceEntryModel";

type EntryState = Extract<WorkspaceEntryState, { kind: "unselected" | "loading" | "error" | "empty" }>;

interface WorkspaceEntryScreenProps {
  language: Language;
  state: EntryState;
  text: V2Copy;
  theme: ThemeMode;
  onLanguageChange: (language: Language) => void;
  onImportCodex: () => void;
  onOpenProject: () => void;
  onRetry: () => void;
  onShowDemo: () => void;
  onStartSession: () => void;
  onThemeChange: (theme: ThemeMode) => void;
}

export function WorkspaceEntryScreen(props: WorkspaceEntryScreenProps) {
  const content = entryContent(props.state, props.text);
  const path = entryRepositoryPath(props.state);

  return (
    <div className="flex h-dvh min-h-0 flex-col bg-background text-foreground" data-theme={props.theme}>
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-border bg-panel px-4 py-2">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-accent-foreground"><Code2 className="h-5 w-5" /></span>
          <div>
            <h1 className="text-sm font-semibold">StrikerCommit</h1>
            <p className="hidden text-xs text-muted-foreground sm:block">{props.text.workspace.entry.productHint}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {(["en", "zh"] as const).map((language) => (
            <Button key={language} onClick={() => props.onLanguageChange(language)} size="sm" variant={props.language === language ? "outline" : "ghost"}>
              {languageLabels[language]}
            </Button>
          ))}
          <Button
            aria-label={props.text.top.theme}
            onClick={() => props.onThemeChange(props.theme === "dark" ? "light" : "dark")}
            size="sm"
            title={props.text.top.theme}
            variant="ghost"
          >
            {props.theme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
      </header>
      <main className="grid min-h-0 flex-1 place-items-center overflow-auto p-4 sm:p-8">
        <section
          aria-live={props.state.kind === "error" ? "assertive" : "polite"}
          className="w-full max-w-xl rounded-lg border border-border bg-panel p-6"
          role={props.state.kind === "error" ? "alert" : undefined}
        >
          <div className="mb-4 flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-subtle">{content.icon}</span>
            <div className="min-w-0">
              <h2 className="text-[22px] font-semibold leading-8">{content.title}</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{content.description}</p>
            </div>
          </div>
          {path ? <p className="mb-4 truncate rounded-md bg-subtle px-3 py-2 font-mono text-xs text-muted-foreground" title={path}>{path}</p> : null}
          {props.state.kind === "error" ? (
            <div className="mb-4 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger">
              <p className="font-semibold">{props.state.error.code}</p>
              <p className="mt-1 break-words">{props.state.error.message}</p>
            </div>
          ) : null}
          <EntryActions {...props} />
        </section>
      </main>
    </div>
  );
}

function EntryActions(props: WorkspaceEntryScreenProps) {
  if (props.state.kind === "loading") {
    return <Button onClick={props.onOpenProject} variant="outline"><FolderOpen className="h-4 w-4" />{props.text.workspace.entry.chooseAnother}</Button>;
  }
  return (
    <div className="flex flex-wrap gap-2">
      {props.state.kind === "empty" ? <Button onClick={props.onStartSession}><Play className="h-4 w-4" />{props.text.workspace.entry.startSession}</Button> : null}
      {props.state.kind === "empty" ? <Button onClick={props.onImportCodex} variant="outline"><Download className="h-4 w-4" />{props.text.workspace.entry.importCodex}</Button> : null}
      {props.state.kind === "error" ? <Button onClick={props.onRetry}><RefreshCw className="h-4 w-4" />{props.text.workspace.entry.retry}</Button> : null}
      <Button onClick={props.onOpenProject} variant="outline"><FolderOpen className="h-4 w-4" />{props.text.workspace.entry.openProject}</Button>
      <Button onClick={props.onShowDemo} variant="ghost">{props.text.workspace.entry.showDemo}</Button>
    </div>
  );
}

function entryContent(state: EntryState, text: V2Copy): { title: string; description: string; icon: ReactNode } {
  if (state.kind === "loading") return { title: text.workspace.entry.loadingTitle, description: text.workspace.entry.loadingDescription, icon: <LoaderCircle className="h-5 w-5 animate-spin text-accent motion-reduce:animate-none" /> };
  if (state.kind === "error") return { title: text.workspace.entry.errorTitle, description: text.workspace.entry.errorDescription, icon: <AlertTriangle className="h-5 w-5 text-danger" /> };
  if (state.kind === "empty") return { title: text.workspace.entry.emptyTitle, description: text.workspace.entry.emptyDescription, icon: <Inbox className="h-5 w-5 text-muted-foreground" /> };
  return { title: text.workspace.entry.unselectedTitle, description: text.workspace.entry.unselectedDescription, icon: <FolderOpen className="h-5 w-5 text-accent" /> };
}

function entryRepositoryPath(state: EntryState): string {
  if (state.kind === "unselected") return "";
  return state.kind === "empty" ? state.data.repositoryPath : state.repositoryPath;
}
