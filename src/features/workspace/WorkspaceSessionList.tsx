import { Camera, GitBranch, Search, SlidersHorizontal } from "lucide-react";
import { useMemo, useState } from "react";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingSkeleton } from "../../components/ui/LoadingSkeleton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { Button } from "../../components/ui/Button";
import { cn } from "../../lib/formatting/cn";
import type { V2Copy } from "../../lib/i18n/v2Copy";
import type { AsyncStatus } from "../../types/contracts";
import { activityStatusLabel, activityTone, shortCommit } from "./workspaceSelectors";
import { groupActivitiesByTask, type ActivityCard, type V2Data } from "./v2Model";

interface WorkspaceSessionListProps {
  activityError?: string | null;
  activityStatus?: AsyncStatus;
  data: V2Data;
  text: V2Copy;
  onCaptureActivity: () => void;
  onImportCodexActivity: () => void;
  onNewActivity: () => void;
  onSelectActivity: (activityId: string) => void;
}

export function WorkspaceSessionList({
  activityError,
  activityStatus,
  data,
  text,
  onCaptureActivity,
  onImportCodexActivity,
  onNewActivity,
  onSelectActivity,
}: WorkspaceSessionListProps) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const sessions = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return data.activities.filter((activity) => {
      const matchText = !normalized
        || activity.title.toLowerCase().includes(normalized)
        || activity.branch.toLowerCase().includes(normalized)
        || activity.source.toLowerCase().includes(normalized);
      const matchStatus = statusFilter === "all" || activity.status.toLowerCase() === statusFilter;
      return matchText && matchStatus;
    });
  }, [data.activities, query, statusFilter]);
  const taskGroups = useMemo(() => groupActivitiesByTask(sessions), [sessions]);
  const showTaskGroups = taskGroups.some((group) => group.taskGroup);

  return (
    <aside className="grid min-h-0 grid-rows-[auto_auto_minmax(0,1fr)] border-r border-border bg-panel">
      <div className="border-b border-border p-3">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{text.workspace.sessions.title}</h2>
          <Button onClick={onCaptureActivity} size="sm" title={text.workspace.sessions.capture} variant="outline">
            <Camera className="h-3.5 w-3.5" />
            {text.workspace.sessions.snap}
          </Button>
        </div>
        <div className="flex h-8 items-center gap-2 rounded-md border border-border bg-background px-2 text-xs text-muted-foreground">
          <Search className="h-3.5 w-3.5" />
          <input className="min-w-0 flex-1 bg-transparent outline-none" onChange={(event) => setQuery(event.target.value)} placeholder={text.workspace.sessions.search} value={query} />
        </div>
      </div>
      <div className="flex items-center gap-2 border-b border-border p-2">
        <select
          className="h-8 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-xs outline-none"
          onChange={(event) => setStatusFilter(event.target.value)}
          value={statusFilter}
        >
          <option value="all">{text.workspace.files.all}</option>
          <option value="reviewing">{text.models.v2.status.reviewing}</option>
          <option value="committed">{text.models.v2.status.committed}</option>
          <option value="cleanup needed">{text.models.v2.status.cleanupNeeded}</option>
          <option value="draft">{text.models.v2.status.draft}</option>
        </select>
        <Button onClick={onImportCodexActivity} size="sm" variant="ghost">{text.workspace.sessions.codex}</Button>
        <Button onClick={onNewActivity} size="sm" variant="ghost">{text.workspace.sessions.manual}</Button>
        <Button size="sm" title={text.workspace.sessions.sort} variant="ghost">
          <SlidersHorizontal className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="workspace-scrollbar min-h-0 overflow-auto p-2">
        {activityStatus === "loading" ? (
          <div className="space-y-2">
            <LoadingSkeleton rows={4} />
          </div>
        ) : null}
        {activityError ? <div className="mb-2 rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-xs text-danger">{activityError}</div> : null}
        {!sessions.length ? (
          <EmptyState description={text.workspace.sessions.empty} title={text.workspace.overview.noSessions} />
        ) : (
          <div className="space-y-2">
            {taskGroups.map((group) => (
              <section className="space-y-2" key={group.id}>
                {showTaskGroups ? (
                  <h3 className="px-1 pt-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {group.taskGroup ? `${text.workspace.sessions.taskGroup}: ${group.taskGroup.title}` : text.workspace.sessions.unassigned}
                  </h3>
                ) : null}
                {group.activities.map((activity) => (
                  <SessionListItem
                    activity={activity}
                    active={activity.id === data.selectedActivityId || (!data.selectedActivityId && activity.id === sessions[0]?.id)}
                    key={activity.id}
                    text={text}
                    onSelect={() => onSelectActivity(activity.id)}
                  />
                ))}
              </section>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}

function SessionListItem({
  active,
  activity,
  text,
  onSelect,
}: {
  active: boolean;
  activity: ActivityCard;
  text: V2Copy;
  onSelect: () => void;
}) {
  const isEmpty = activity.turnCount === 0 && activity.fileCount === 0;
  const hasDeltas = activity.additions > 0 || activity.deletions > 0;
  return (
    <button
      className={cn(
        "w-full rounded-lg border bg-background p-3 text-left transition-colors",
        active ? "border-border bg-selected border-l-2 border-l-accent" : "border-border hover:bg-muted/70",
        isEmpty ? "opacity-60" : "",
      )}
      onClick={onSelect}
      type="button"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <span className="shrink-0 text-xs text-muted-foreground">{activity.time}</span>
            <span className="truncate text-sm font-semibold">{activity.title}</span>
            {isEmpty ? (
              <span className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground">{text.workspace.sessions.emptyBadge}</span>
            ) : null}
          </div>
          <div className="mt-2 flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <GitBranch className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate font-mono text-foreground">{activity.branch}</span>
          </div>
        </div>
        <StatusBadge tone={activityTone(activity.status)}>{activityStatusLabel(activity.status, text)}</StatusBadge>
      </div>
      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
        {isEmpty ? (
          <span className="truncate">{text.workspace.sessions.emptyActivity}</span>
        ) : (
          <span className="truncate font-mono">
            {activity.fileCount} {text.workspace.sessions.files} · {activity.turnCount} {text.workspace.sessions.turns} · {shortCommit(activity.headCommit)}
          </span>
        )}
        {hasDeltas ? (
          <span className="shrink-0 font-mono">
            <span className="text-success">+{activity.additions}</span> <span className="text-danger">-{activity.deletions}</span>
          </span>
        ) : null}
      </div>
      <p className="mt-2 line-clamp-1 text-xs text-muted-foreground">{activity.source}</p>
    </button>
  );
}
