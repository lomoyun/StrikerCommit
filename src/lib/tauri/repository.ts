import { invokeCommand } from "./invoke";
import type { FileDiff, RepositoryStatus } from "../../types/contracts";

export function getRepositoryStatus(path: string): Promise<RepositoryStatus> {
  return invokeCommand<RepositoryStatus>("get_repository_status", { path });
}

export function getFileDiff(path: string, filePath: string): Promise<FileDiff> {
  return invokeCommand<FileDiff>("get_file_diff", { path, filePath });
}
