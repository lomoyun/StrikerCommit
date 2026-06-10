import { invokeCommand } from "./invoke";
import type { CreateTaskInput, CreateTaskSnapshotInput, Task, TaskSnapshot } from "../../types/contracts";

export function createTask(input: CreateTaskInput): Promise<Task> {
  return invokeCommand<Task>("create_task", { input });
}

export function listTasks(): Promise<Task[]> {
  return invokeCommand<Task[]>("list_tasks");
}

export function archiveTask(taskId: string): Promise<Task> {
  return invokeCommand<Task>("archive_task", { taskId });
}

export function createTaskSnapshot(input: CreateTaskSnapshotInput): Promise<TaskSnapshot> {
  return invokeCommand<TaskSnapshot>("create_task_snapshot", { input });
}

export function listTaskSnapshots(taskId: string): Promise<TaskSnapshot[]> {
  return invokeCommand<TaskSnapshot[]>("list_task_snapshots", { taskId });
}
