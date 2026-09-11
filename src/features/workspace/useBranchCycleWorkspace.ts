import { useCallback, useEffect, useRef, useState } from "react";
import { loadBranchCycleWorkspace, saveBranchCycleWorkspace } from "../../lib/tauri/branchCycleWorkspace";
import { hasTauriRuntime } from "../../lib/tauri/invoke";
import type {
  AppError,
  AsyncStatus,
  BranchCycleWorkspaceRecord,
  BranchCycleWorkspaceScope,
  BranchCycleWorkspaceState,
} from "../../types/contracts";

export interface BranchCycleWorkspaceController {
  record: BranchCycleWorkspaceRecord | null;
  status: AsyncStatus;
  error: AppError | null;
  save: (state: BranchCycleWorkspaceState) => Promise<void>;
  reload: () => Promise<void>;
}

export function useBranchCycleWorkspace(scope: BranchCycleWorkspaceScope | null): BranchCycleWorkspaceController {
  const [record, setRecord] = useState<BranchCycleWorkspaceRecord | null>(null);
  const [status, setStatus] = useState<AsyncStatus>("idle");
  const [error, setError] = useState<AppError | null>(null);
  const generation = useRef(0);
  const reload = useCallback(async () => {
    const currentScope = scope;
    const currentGeneration = ++generation.current;
    if (!currentScope) {
      setRecord(null);
      setStatus("idle");
      setError(null);
      return;
    }
    if (!hasTauriRuntime()) {
      setRecord(emptyRecord(currentScope));
      setStatus("success");
      setError(null);
      return;
    }
    setStatus("loading");
    setError(null);
    try {
      const result = await loadBranchCycleWorkspace(currentScope);
      if (generation.current !== currentGeneration) return;
      setRecord(result);
      setStatus("success");
    } catch (cause) {
      if (generation.current !== currentGeneration) return;
      setError(toAppError(cause));
      setStatus("error");
    }
  }, [scope]);

  useEffect(() => { void reload(); }, [reload]);

  const save = useCallback(async (state: BranchCycleWorkspaceState) => {
    if (!scope) return;
    const optimistic = { ...(record ?? emptyRecord(scope)), state, stale: false };
    setRecord(optimistic);
    if (!hasTauriRuntime()) return;
    setStatus("loading");
    setError(null);
    try {
      const result = await saveBranchCycleWorkspace({ ...scope, state });
      setRecord(result);
      setStatus("success");
    } catch (cause) {
      setRecord({ ...optimistic, persisted: false });
      setError(toAppError(cause));
      setStatus("error");
      throw cause;
    }
  }, [record, scope]);

  return { record, status, error, save, reload };
}

export function emptyBranchCycleWorkspaceState(): BranchCycleWorkspaceState {
  return {
    version: 1,
    attributionAssignments: [],
    readinessAcknowledgements: [],
    commitPlanAdjustments: { manuallyExcludedPaths: [], manuallyIncludedPaths: [], messageOverrides: {} },
  };
}

function emptyRecord(scope: BranchCycleWorkspaceScope): BranchCycleWorkspaceRecord {
  return {
    repositoryPath: scope.repositoryPath,
    branchName: scope.branchName,
    cycleBaseCommit: scope.cycleBaseCommit,
    sourceHeadCommit: scope.headCommit,
    state: emptyBranchCycleWorkspaceState(),
    stale: false,
    persisted: false,
    createdAt: "",
    updatedAt: "",
  };
}

function toAppError(cause: unknown): AppError {
  if (cause && typeof cause === "object" && "code" in cause && "message" in cause) {
    return cause as AppError;
  }
  return {
    code: "RuntimeUnavailable",
    message: cause instanceof Error ? cause.message : "Unable to save Branch Cycle decisions",
    recoverable: true,
  };
}
