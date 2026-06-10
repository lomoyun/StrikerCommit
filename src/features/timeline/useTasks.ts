import { useCallback, useEffect, useMemo, useState } from "react";
import {
  archiveTask,
  createTask,
  createTaskSnapshot,
  listTaskSnapshots,
  listTasks,
} from "../../lib/tauri/tasks";
import type {
  AppError,
  AsyncStatus,
  CreateTaskSnapshotInput,
  Task,
  TaskSnapshot,
} from "../../types/contracts";

interface TasksState {
  tasks: Task[];
  snapshots: TaskSnapshot[];
  selectedTask: Task | null;
  status: AsyncStatus;
  snapshotStatus: AsyncStatus;
  error: AppError | null;
  snapshotError: AppError | null;
  activeCount: number;
  archivedCount: number;
  refresh: () => Promise<void>;
  create: (title: string) => Promise<void>;
  archive: (taskId: string) => Promise<void>;
  selectTask: (taskId: string) => Promise<void>;
  saveSnapshot: (input: CreateTaskSnapshotInput) => Promise<void>;
}

export function useTasks(): TasksState {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [snapshots, setSnapshots] = useState<TaskSnapshot[]>([]);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [status, setStatus] = useState<AsyncStatus>("idle");
  const [snapshotStatus, setSnapshotStatus] = useState<AsyncStatus>("idle");
  const [error, setError] = useState<AppError | null>(null);
  const [snapshotError, setSnapshotError] = useState<AppError | null>(null);

  const selectedTask = useMemo(
    () => tasks.find((task) => task.id === selectedTaskId) ?? tasks.find((task) => task.status === "active") ?? null,
    [selectedTaskId, tasks],
  );
  const activeCount = tasks.filter((task) => task.status === "active").length;
  const archivedCount = tasks.filter((task) => task.status === "archived").length;

  const loadSnapshots = useCallback(async (taskId: string) => {
    setSnapshotStatus("loading");
    setSnapshotError(null);

    try {
      setSnapshots(await listTaskSnapshots(taskId));
      setSnapshotStatus("success");
    } catch (cause) {
      setSnapshotError(toAppError(cause));
      setSnapshotStatus("error");
    }
  }, []);

  const loadTasks = useCallback(async (preferredTaskId?: string) => {
    setStatus("loading");
    setError(null);

    try {
      const nextTasks = await listTasks();
      setTasks(nextTasks);
      setStatus("success");

      const nextSelected = preferredTaskId ?? selectedTaskId ?? nextTasks.find((task) => task.status === "active")?.id ?? null;
      if (nextSelected) {
        setSelectedTaskId(nextSelected);
        await loadSnapshots(nextSelected);
      }
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
    }
  }, [loadSnapshots, selectedTaskId]);

  const refresh = useCallback(async () => {
    await loadTasks();
  }, [loadTasks]);

  const create = useCallback(async (title: string) => {
    setStatus("loading");
    setError(null);

    try {
      const task = await createTask({ title });
      setSelectedTaskId(task.id);
      await loadTasks(task.id);
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
    }
  }, [loadTasks]);

  const archive = useCallback(async (taskId: string) => {
    setStatus("loading");
    setError(null);

    try {
      await archiveTask(taskId);
      if (selectedTaskId === taskId) {
        setSelectedTaskId(null);
        setSnapshots([]);
      }
      await refresh();
    } catch (cause) {
      setError(toAppError(cause));
      setStatus("error");
    }
  }, [refresh, selectedTaskId]);

  const selectTask = useCallback(async (taskId: string) => {
    setSelectedTaskId(taskId);
    await loadSnapshots(taskId);
  }, [loadSnapshots]);

  const saveSnapshot = useCallback(async (input: CreateTaskSnapshotInput) => {
    setSnapshotStatus("loading");
    setSnapshotError(null);

    try {
      await createTaskSnapshot(input);
      await loadSnapshots(input.taskId);
    } catch (cause) {
      setSnapshotError(toAppError(cause));
      setSnapshotStatus("error");
    }
  }, [loadSnapshots]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return {
    tasks,
    snapshots,
    selectedTask,
    status,
    snapshotStatus,
    error,
    snapshotError,
    activeCount,
    archivedCount,
    refresh,
    create,
    archive,
    selectTask,
    saveSnapshot,
  };
}

function toAppError(cause: unknown): AppError {
  if (cause && typeof cause === "object" && "code" in cause && "message" in cause) {
    const error = cause as AppError;
    return {
      code: error.code,
      message: error.message,
      recoverable: error.recoverable,
      details: error.details,
    };
  }

  return {
    code: "RuntimeUnavailable",
    message: cause instanceof Error ? cause.message : "Unable to reach the desktop runtime",
    recoverable: true,
  };
}
