import { invokeCommand } from "./invoke";
import type {
  BranchCycleInput,
  FileDiff,
  GitBranchCycle,
  GitBranchLog,
  GitVisualization,
  RepositoryStatus,
} from "../../types/contracts";

export function getRepositoryStatus(path: string): Promise<RepositoryStatus> {
  return invokeCommand<RepositoryStatus>("get_repository_status", { path });
}

export function getGitVisualization(path: string): Promise<GitVisualization> {
  return invokeCommand<GitVisualization>("get_git_visualization", { path });
}

export function getGitBranchLog(path: string, branchName: string): Promise<GitBranchLog> {
  return invokeCommand<GitBranchLog>("get_git_branch_log", { path, branchName });
}

export function getGitBranchCycle(input: BranchCycleInput): Promise<GitBranchCycle> {
  return invokeCommand<GitBranchCycle>("get_git_branch_cycle", { input });
}

export function switchGitBranch(path: string, branchName: string): Promise<GitVisualization> {
  return invokeCommand<GitVisualization>("switch_git_branch", { path, branchName });
}

export function getFileDiff(path: string, filePath: string): Promise<FileDiff> {
  return invokeCommand<FileDiff>("get_file_diff", { path, filePath });
}
