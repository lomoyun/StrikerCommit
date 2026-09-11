import type { Language } from "../../lib/i18n/copy";
import type { PartialReviewContext, ReviewContext } from "../workspace/reviewContextModel";
import type { TllWorkspaceState } from "./useTllWorkspace";
import { taskCopy } from "./taskCopy";
import { visualCopy } from "../../lib/i18n/visualCopy";

export function TaskScopeBar({ store, language, context, navigate }: { store: TllWorkspaceState; language: Language; context: ReviewContext; navigate: (patch: PartialReviewContext) => void }) {
  const copy = taskCopy(language), visual = visualCopy(language);
  const tabs = [{ id: "tasks", label: visual.goal }, { id: "agent", label: visual.chat }, { id: "session", label: copy.review }, { id: "changes", label: copy.commit }] as const;
  return <div className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 bg-panel px-4 py-2" data-testid="task-scope-bar">
    <label className="flex min-w-0 max-w-full items-center gap-2 text-xs text-muted-foreground"><span>Task</span>
      <select aria-label={copy.tasks} className="h-9 min-w-0 max-w-72 rounded-md border border-border bg-subtle px-2 text-sm font-medium text-foreground" value={context.taskId ?? ""} onChange={e => navigate({ taskId: e.target.value || undefined, commitProposalId: undefined })}>
        <option value="">{copy.repositoryScope}</option>
        {context.taskId && !store.tasks.some(t => t.meta.id === context.taskId) && <option value={context.taskId}>{context.taskId} · ?</option>}
        {store.tasks.map(t => <option key={t.meta.id} value={t.meta.id}>{t.meta.title} · {copy.status[t.meta.status]}</option>)}
      </select>
    </label>
    <nav className="workspace-scrollbar flex min-w-0 max-w-full gap-1 overflow-x-auto" aria-label={visual.workspace}>
      {tabs.map(tab => <button key={tab.id} className="workbench-tab" aria-current={context.view === tab.id ? "page" : undefined} data-view={tab.id} onClick={() => navigate({ view: tab.id })}>{tab.label}</button>)}
    </nav>
    {context.view === "changes" && <span className="ml-auto text-xs text-muted-foreground" title={copy.gitOff}>{visual.commitBoundary}</span>}
  </div>;
}
