import type { AppError, AsyncStatus } from "../../types/contracts";
import type { V2Data } from "./v2Model";

export type WorkspaceEntryState =
  | { kind: "unselected" }
  | { kind: "loading"; repositoryPath: string }
  | { kind: "error"; repositoryPath: string; error: AppError }
  | { kind: "empty"; data: V2Data }
  | { kind: "live"; data: V2Data }
  | { kind: "demo"; data: V2Data; source: "browserPreview" | "userRequested" };

interface WorkspaceEntryInput {
  runtime: string | null;
  demoRequested: boolean;
  repositoryPath: string;
  repositoryStatus: AsyncStatus;
  repositoryError: AppError | null;
  reviewSessionStatus: AsyncStatus;
  reviewSessionError: AppError | null;
  liveData: V2Data | null;
  demoData: V2Data;
}

export function deriveWorkspaceEntryState(input: WorkspaceEntryInput): WorkspaceEntryState {
  if (input.runtime === "browser-preview") {
    return { kind: "demo", data: input.demoData, source: "browserPreview" };
  }
  if (input.demoRequested) {
    return { kind: "demo", data: input.demoData, source: "userRequested" };
  }
  if (!input.runtime) {
    return { kind: "loading", repositoryPath: input.repositoryPath };
  }
  if (!input.repositoryPath.trim()) {
    return { kind: "unselected" };
  }
  if (input.repositoryStatus === "error" || input.reviewSessionStatus === "error") {
    return {
      kind: "error",
      repositoryPath: input.repositoryPath,
      error: input.repositoryError ?? input.reviewSessionError ?? unknownLoadError(),
    };
  }
  if (input.repositoryStatus !== "success" || !input.liveData) {
    return { kind: "loading", repositoryPath: input.repositoryPath };
  }
  if (!input.liveData.repositoryStatus.changes.length && !input.liveData.activities.length) {
    if (input.reviewSessionStatus !== "success") {
      return { kind: "loading", repositoryPath: input.repositoryPath };
    }
    return { kind: "empty", data: input.liveData };
  }
  return { kind: "live", data: input.liveData };
}

function unknownLoadError(): AppError {
  return {
    code: "WorkspaceLoadFailed",
    message: "Unable to load the selected workspace",
    recoverable: true,
  };
}
