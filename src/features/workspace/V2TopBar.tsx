import { Code2, FolderOpen, GitBranch, RefreshCw, Settings } from "lucide-react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Dialog } from "../../components/ui/Dialog";
import type { V2WorkbenchProps, WorkspaceView } from "./V2Workbench";
import { projectName, shortCommit } from "./workspaceSelectors";
import { visualCopy } from "../../lib/i18n/visualCopy";

export function TopBar(props: V2WorkbenchProps & { activeView: WorkspaceView; onDrawerOpen: () => void; onViewChange: (view: WorkspaceView) => void }) {
  const { activeView, data, language, theme, text, onLanguageChange, onOpenProject, onPathChange, onRefresh, onThemeChange, onViewChange } = props;
  const copy = visualCopy(language);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [pathDraft, setPathDraft] = useState(data.repositoryPath);
  return <header className="z-20 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-panel px-4">
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-foreground text-panel" title="StrikerCommit"><Code2 className="h-4 w-4" /></span>
    <button className="min-w-0 max-w-56 text-left" title={data.repositoryPath} onClick={onOpenProject}>
      <span className="block truncate text-sm font-semibold">{projectName(data.repositoryPath)}</span>
      <span className="block text-[11px] text-muted-foreground">StrikerCommit</span>
    </button>
    <span className="hidden min-w-0 max-w-48 items-center gap-1.5 border-l border-border pl-3 text-xs text-muted-foreground sm:flex" title={data.branch + " · " + shortCommit(data.repositoryStatus.head)}><GitBranch className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{data.branch}</span></span>
    <nav className="ml-auto flex shrink-0 gap-1" aria-label={language === "zh" ? "主导航" : "Main navigation"}>
      <button className="workbench-tab" aria-current={activeView === "overview" ? "page" : undefined} onClick={() => onViewChange("overview")}>{text.workspace.nav.overview}</button>
      <button className="workbench-tab" aria-current={activeView !== "overview" ? "page" : undefined} onClick={() => onViewChange("tasks")}>{copy.workspace}</button>
    </nav>
    <div className="hidden sm:block"><StatusBadge dot={false} tone={data.mode === "demo" ? "warning" : "neutral"}>{data.mode === "demo" ? text.top.demo : text.top.live}</StatusBadge></div>
    <Button aria-label={text.top.refresh} title={text.top.refresh} onClick={onRefresh} variant="ghost" size="sm"><RefreshCw className="h-4 w-4" /></Button>
    <Button aria-label={text.top.settings} title={text.top.settings} onClick={() => { setPathDraft(data.repositoryPath); setSettingsOpen(true); }} variant="ghost" size="sm"><Settings className="h-4 w-4" /></Button>
    {settingsOpen && <Dialog title={text.top.settings} onClose={() => setSettingsOpen(false)} className="max-w-lg">
      <div className="space-y-6">
        <section><label className="workbench-label" htmlFor="workspace-project-path">{text.top.openProject}</label><input id="workspace-project-path" className="workbench-input" value={pathDraft} onChange={e => setPathDraft(e.target.value)} />
          <div className="mt-3 flex gap-2"><Button disabled={!pathDraft.trim()} onClick={() => { onPathChange(pathDraft.trim()); setSettingsOpen(false); }}>{text.top.openProject}</Button><Button variant="outline" onClick={() => { onOpenProject(); setSettingsOpen(false); }}><FolderOpen className="h-4 w-4" />{language === "zh" ? "选择目录" : "Browse"}</Button></div>
        </section>
        <section className="border-t border-border pt-4"><label className="workbench-label" htmlFor="workspace-theme">{text.top.theme}</label><select id="workspace-theme" className="workbench-input" value={theme} onChange={e => onThemeChange(e.target.value as "light" | "dark")}><option value="light">{language === "zh" ? "浅色 · 暖白" : "Light · Warm white"}</option><option value="dark">{language === "zh" ? "暗色 · 石墨" : "Dark · Graphite"}</option></select></section>
        <section><label className="workbench-label" htmlFor="workspace-language">{language === "zh" ? "界面语言" : "Language"}</label><select id="workspace-language" className="workbench-input" value={language} onChange={e => onLanguageChange(e.target.value as "zh" | "en")}><option value="zh">中文</option><option value="en">English</option></select></section>
      </div>
    </Dialog>}
  </header>;
}
