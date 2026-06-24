import { AlertTriangle, Code2, FileText, FolderOpen, GitBranch, GitCommit, Moon, MoreHorizontal, RefreshCw, Search, Settings, Sidebar, Sun, Users } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { cn } from "../../lib/formatting/cn";
import { languageLabels } from "../../lib/i18n/copy";
import type { V2WorkbenchProps, WorkspaceView } from "./V2Workbench";
import { projectName, riskLabelText, riskTone, shortCommit } from "./workspaceSelectors";

export function TopBar({
  activeView,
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
  onViewChange,
}: V2WorkbenchProps & { activeView: WorkspaceView; onDrawerOpen: () => void; onViewChange: (view: WorkspaceView) => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const activeSessions = data.activities.filter((activity) => activity.status === "Reviewing").length;

  return (
    <header className="sticky top-0 z-10 flex h-16 items-center justify-between gap-3 border-b border-border bg-panel px-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
          <Code2 className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-base font-semibold">{text.top.subtitle}</h1>
            <StatusBadge className="h-5 px-1.5 text-[11px]" dot={false} tone={data.mode === "demo" ? "warning" : "success"}>
              {data.mode === "demo" ? text.top.demo : text.top.live}
            </StatusBadge>
          </div>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">{projectName(data.repositoryPath)}</p>
        </div>
        <nav className="hidden rounded-lg border border-border bg-background p-0.5 lg:inline-flex">
          {(["overview", "session", "changes"] as WorkspaceView[]).map((view) => (
            <button
              className={cn("h-8 rounded-md px-3 text-xs font-medium", activeView === view ? "bg-accent/10 text-accent" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
              key={view}
              onClick={() => onViewChange(view)}
              type="button"
            >
              {text.workspace.nav[view]}
            </button>
          ))}
        </nav>
      </div>

      <div className="hidden min-w-0 flex-1 grid-cols-5 gap-2 xl:grid">
        <HeaderMetricCard icon={<GitBranch className="h-4 w-4" />} label={text.workspace.metrics.branch} tone="success" value={data.branch} />
        <HeaderMetricCard icon={<GitCommit className="h-4 w-4" />} label={text.workspace.metrics.latestCommit} value={shortCommit(data.repositoryStatus.head)} />
        <HeaderMetricCard icon={<Users className="h-4 w-4" />} label={text.workspace.metrics.activeSessions} tone={activeSessions ? "primary" : "default"} value={activeSessions} />
        <HeaderMetricCard icon={<FileText className="h-4 w-4" />} label={text.workspace.metrics.changedFiles} tone={data.repositoryStatus.changes.length ? "warning" : "success"} value={data.repositoryStatus.changes.length} />
        <HeaderMetricCard
          icon={<AlertTriangle className="h-4 w-4" />}
          label={text.workspace.metrics.risk}
          tone={riskTone(data.reviewSession.riskAssessment.level) === "danger" ? "danger" : riskTone(data.reviewSession.riskAssessment.level) === "warning" ? "warning" : "success"}
          value={riskLabelText(data.reviewSession.riskAssessment.level, text)}
        />
      </div>

      <Toolbar
        language={language}
        menuOpen={menuOpen}
        path={data.repositoryPath}
        setMenuOpen={setMenuOpen}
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

function HeaderMetricCard({
  icon,
  label,
  tone = "default",
  value,
}: {
  icon: ReactNode;
  label: string;
  tone?: "default" | "success" | "warning" | "danger" | "primary";
  value: ReactNode;
}) {
  const toneClass = {
    default: "text-foreground",
    danger: "text-danger",
    primary: "text-accent",
    success: "text-success",
    warning: "text-warning",
  }[tone];

  return (
    <div className="min-w-0 rounded-lg border border-border bg-background px-3 py-2 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span className={cn("shrink-0", toneClass)}>{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <div className={cn("mt-1 truncate font-mono text-sm font-semibold", toneClass)}>{value}</div>
    </div>
  );
}

function Toolbar({
  language,
  menuOpen,
  path,
  setMenuOpen,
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
  menuOpen: boolean;
  path: string;
  setMenuOpen: (open: boolean) => void;
  onDrawerOpen: () => void;
}) {
  const [searchValue, setSearchValue] = useState("");

  return (
    <div className="relative flex min-w-0 items-center justify-end gap-2">
      <label className="hidden h-8 w-48 items-center gap-2 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground xl:flex">
        <Search className="h-3.5 w-3.5" />
        <input
          aria-label={text.top.search}
          className="min-w-0 flex-1 bg-transparent outline-none"
          onChange={(event) => setSearchValue(event.target.value)}
          placeholder={text.top.search}
          value={searchValue}
        />
      </label>
      <Button onClick={onOpenProject} size="sm" variant="outline">
        <FolderOpen className="h-3.5 w-3.5" />
        <span className="hidden 2xl:inline">{text.top.openProject}</span>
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
      <Button onClick={() => setMenuOpen(!menuOpen)} size="sm" variant="ghost" title={text.top.settings}>
        <Settings className="h-3.5 w-3.5" />
      </Button>
      <Button onClick={() => setMenuOpen(!menuOpen)} size="sm" variant="ghost" title={text.top.more}>
        <MoreHorizontal className="h-3.5 w-3.5" />
      </Button>
      <div className="hidden rounded-md border border-border bg-background p-0.5 lg:inline-flex">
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
      {menuOpen ? (
        <div className="workspace-scrollbar absolute right-0 top-11 z-20 max-h-[calc(100vh-5rem)] w-80 overflow-auto rounded-lg border border-border bg-panel p-3 text-xs shadow-[0_4px_12px_rgba(16,24,40,0.12)]">
          <div className="mb-3">
            <div className="mb-1 font-semibold text-foreground">{text.top.openProject}</div>
            <input
              className="w-full rounded-md border border-border bg-background p-2 font-mono text-muted-foreground outline-none focus:ring-2 focus:ring-accent"
              onChange={(event) => onPathChange(event.target.value)}
              title={path}
              value={path}
            />
          </div>
          <div className="mb-3 grid grid-cols-2 gap-2">
            <button className="rounded-md border border-border bg-background px-2 py-2 text-left hover:bg-muted" onClick={() => onThemeChange(theme === "dark" ? "light" : "dark")} type="button">
              {text.top.theme}: {theme}
            </button>
            <button className="rounded-md border border-border bg-background px-2 py-2 text-left hover:bg-muted" onClick={onRefresh} type="button">
              {text.top.refresh}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {(["en", "zh"] as const).map((item) => (
              <button
                className={cn("rounded-md border px-2 py-2", language === item ? "border-accent bg-accent/10 text-accent" : "border-border bg-background text-muted-foreground")}
                key={item}
                onClick={() => onLanguageChange(item)}
                type="button"
              >
                {languageLabels[item]}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
