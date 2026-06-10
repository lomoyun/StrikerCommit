import { Archive, Camera, GitCommit, Plus, RefreshCw } from "lucide-react";
import type { FormEvent } from "react";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Panel, PanelHeader } from "../../components/ui/Panel";
import type { AppCopy } from "../../lib/i18n/copy";
import type { RepositoryStatus, TaskSnapshot } from "../../types/contracts";
import { useTasks } from "./useTasks";

interface TimelinePanelProps {
  repositoryStatus: RepositoryStatus | null;
  text: AppCopy["timeline"];
}

export function TimelinePanel({ repositoryStatus, text }: TimelinePanelProps) {
  const [title, setTitle] = useState("");
  const tasks = useTasks();
  const canSaveSnapshot = Boolean(tasks.selectedTask && repositoryStatus);

  async function handleCreate(event: FormEvent) {
    event.preventDefault();
    const nextTitle = title.trim();
    if (!nextTitle) {
      return;
    }

    await tasks.create(nextTitle);
    setTitle("");
  }

  async function handleSaveSnapshot() {
    if (!tasks.selectedTask || !repositoryStatus) {
      return;
    }

    await tasks.saveSnapshot({
      taskId: tasks.selectedTask.id,
      repositoryPath: repositoryStatus.path,
      branch: repositoryStatus.branch,
      summary: text.snapshotSummary(repositoryStatus.changes.length, repositoryStatus.branch),
      changeStats: {
        changedFiles: repositoryStatus.changes.length,
        additions: repositoryStatus.changes.reduce((total, change) => total + change.additions, 0),
        deletions: repositoryStatus.changes.reduce((total, change) => total + change.deletions, 0),
      },
    });
  }

  return (
    <Panel className="flex h-full flex-col">
      <PanelHeader>
        <div>
          <h2 className="text-sm font-semibold">{text.title}</h2>
          <p className="text-xs text-muted-foreground">{text.subtitle}</p>
        </div>
        <Button
          disabled={tasks.status === "loading"}
          onClick={tasks.refresh}
          size="sm"
          variant="ghost"
          title={text.refreshTasks}
        >
          <RefreshCw className="h-4 w-4" />
        </Button>
      </PanelHeader>

      <form className="flex gap-2 border-b border-border p-3" onSubmit={handleCreate}>
        <input
          className="min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-sm outline-none focus:ring-2 focus:ring-accent"
          onChange={(event) => setTitle(event.target.value)}
          placeholder={text.newTask}
          value={title}
        />
        <Button disabled={tasks.status === "loading" || !title.trim()} size="sm" title={text.createTask}>
          <Plus className="h-4 w-4" />
        </Button>
      </form>

      {tasks.error ? (
        <div className="border-b border-border px-3 py-2 text-xs text-amber-600">{tasks.error.message}</div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-auto">
        <div className="space-y-2 p-3">
          {tasks.tasks.length === 0 ? (
            <div className="rounded-md border border-border bg-background p-3 text-xs text-muted-foreground">
              {text.emptyTasks}
            </div>
          ) : null}

          {tasks.tasks.map((task) => (
            <button
              className={`w-full rounded-md border p-3 text-left ${
                tasks.selectedTask?.id === task.id ? "border-accent bg-muted" : "border-border bg-background"
              }`}
              key={task.id}
              onClick={() => void tasks.selectTask(task.id)}
              type="button"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">{task.title}</span>
                <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                {task.status === "active" ? text.active : text.archived}
                </span>
              </div>
              <p className="mt-1 truncate text-xs text-muted-foreground">
                {text.updated} {formatTimestamp(task.updatedAt, text.unknown)}
              </p>
            </button>
          ))}
        </div>

        <div className="border-t border-border p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase text-muted-foreground">{text.snapshots}</h3>
            <Button
              disabled={!canSaveSnapshot || tasks.snapshotStatus === "loading"}
              onClick={handleSaveSnapshot}
              size="sm"
              variant="outline"
              title={text.saveSnapshot}
            >
              <Camera className="h-3.5 w-3.5" />
              {text.save}
            </Button>
          </div>

          {tasks.snapshotError ? (
            <p className="mb-2 text-xs text-amber-600">{tasks.snapshotError.message}</p>
          ) : null}

          {tasks.snapshots.length === 0 ? (
            <p className="text-xs text-muted-foreground">{text.emptySnapshots}</p>
          ) : (
            <div className="space-y-2">
              {tasks.snapshots.map((snapshot, index) => (
                <SnapshotRow key={`${snapshot.createdAt}-${index}`} snapshot={snapshot} text={text} />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="mt-auto border-t border-border p-3">
        <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <GitCommit className="h-3.5 w-3.5" />
            {tasks.activeCount} {text.active}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Archive className="h-3.5 w-3.5" />
            {tasks.archivedCount} {text.archived}
          </span>
        </div>
        {tasks.selectedTask?.status === "active" ? (
          <Button
            className="mt-2 w-full"
            disabled={tasks.status === "loading"}
            onClick={() => tasks.selectedTask && void tasks.archive(tasks.selectedTask.id)}
            size="sm"
            variant="outline"
          >
            <Archive className="h-3.5 w-3.5" />
            {text.archiveTask}
          </Button>
        ) : null}
      </div>
    </Panel>
  );
}

function SnapshotRow({ snapshot, text }: { snapshot: TaskSnapshot; text: AppCopy["timeline"] }) {
  return (
    <div className="rounded-md border border-border bg-background p-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="truncate font-medium">{snapshot.branch}</span>
        <span className="shrink-0 text-muted-foreground">{formatTimestamp(snapshot.createdAt, text.unknown)}</span>
      </div>
      <p className="mt-1 truncate text-xs text-muted-foreground">
        {snapshot.changeStats.changedFiles} {text.files}, +{snapshot.changeStats.additions} / -
        {snapshot.changeStats.deletions}
      </p>
    </div>
  );
}

function formatTimestamp(timestamp: string, fallback: string): string {
  const seconds = Number(timestamp);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return fallback;
  }

  return new Date(seconds * 1000).toLocaleString();
}
