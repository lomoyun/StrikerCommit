import { FolderOpen, GitBranch, Moon, RefreshCw, Search, Settings, Sidebar, Sun } from "lucide-react";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/formatting/cn";
import { languageLabels } from "../../lib/i18n/copy";
import type { V2WorkbenchProps } from "./V2Workbench";

export function TopBar({
  data,
  language,
  theme,
  text,
  onDrawerOpen,
  onLanguageChange,
  onOpenProject,
  onPathChange,
  onRefresh,
  onThemeChange,
}: V2WorkbenchProps & { onDrawerOpen: () => void }) {
  const reviewSession = data.reviewSession;
  const baseCommit = shortCommit(reviewSession.agentSession.baseCommit);
  const headCommit = shortCommit(reviewSession.currentSnapshot.headCommit);

  return (
    <header className="flex h-14 items-center justify-between border-b border-border bg-panel px-3">
      <div className="flex min-w-0 items-center gap-3">
        <div className="rounded-md bg-accent px-2 py-1 text-xs font-semibold text-accent-foreground">{text.top.product}</div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <span>{text.top.subtitle}</span>
            <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
              {data.mode === "demo" ? text.top.demo : text.top.live}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <GitBranch className="h-3.5 w-3.5" />
              {data.branch}
            </span>
            <span className="truncate">{data.review.title}</span>
            <span>
              {data.repositoryStatus.changes.length} {text.top.files}
            </span>
            <span>{data.riskLabel}</span>
            <span>
              {text.top.base} {baseCommit} - {text.top.head} {headCommit}
            </span>
            <span>{reviewSession.currentSnapshot.isDirty ? text.top.dirty : text.top.clean}</span>
          </div>
        </div>
      </div>
      <Toolbar
        language={language}
        path={data.repositoryPath}
        theme={theme}
        text={text}
        onDrawerOpen={onDrawerOpen}
        onLanguageChange={onLanguageChange}
        onOpenProject={onOpenProject}
        onPathChange={onPathChange}
        onRefresh={onRefresh}
        onThemeChange={onThemeChange}
      />
    </header>
  );
}

function shortCommit(value: string) {
  return value.slice(0, 7);
}

function Toolbar({
  language,
  path,
  theme,
  text,
  onDrawerOpen,
  onLanguageChange,
  onOpenProject,
  onPathChange,
  onRefresh,
  onThemeChange,
}: Pick<
  V2WorkbenchProps,
  "language" | "theme" | "text" | "onLanguageChange" | "onOpenProject" | "onPathChange" | "onRefresh" | "onThemeChange"
> & {
  path: string;
  onDrawerOpen: () => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center justify-end gap-2 pl-4">
      <div className="hidden h-8 w-48 items-center gap-2 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground xl:flex">
        <Search className="h-3.5 w-3.5" />
        {text.top.search}
      </div>
      <input
        className="h-8 min-w-0 max-w-[360px] flex-1 rounded-md border border-border bg-background px-2 font-mono text-xs outline-none focus:ring-2 focus:ring-accent"
        onChange={(event) => onPathChange(event.target.value)}
        value={path}
      />
      <Button onClick={onOpenProject} size="sm" variant="outline">
        <FolderOpen className="h-3.5 w-3.5" />
        {text.top.openProject}
      </Button>
      <Button onClick={onRefresh} size="sm" variant="ghost" title={text.top.refresh}>
        <RefreshCw className="h-3.5 w-3.5" />
      </Button>
      <Button onClick={onDrawerOpen} size="sm" variant="ghost" title={text.insight.filesDrawer}>
        <Sidebar className="h-3.5 w-3.5" />
      </Button>
      <Button onClick={() => onThemeChange(theme === "dark" ? "light" : "dark")} size="sm" variant="ghost" title={text.top.theme}>
        {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
      </Button>
      <Button size="sm" variant="ghost" title={text.top.settings}>
        <Settings className="h-3.5 w-3.5" />
      </Button>
      <div className="inline-flex rounded-md border border-border bg-background p-0.5">
        {(["en", "zh"] as const).map((item) => (
          <button
            className={cn("h-6 rounded px-2 text-[11px]", language === item ? "bg-muted text-foreground" : "text-muted-foreground")}
            key={item}
            onClick={() => onLanguageChange(item)}
            type="button"
          >
            {languageLabels[item]}
          </button>
        ))}
      </div>
    </div>
  );
}
