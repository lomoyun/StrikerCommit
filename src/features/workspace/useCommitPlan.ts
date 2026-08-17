import { useEffect, useState } from "react";
import { generateCommitPlan } from "../../lib/tauri/commit";
import { hasTauriRuntime } from "../../lib/tauri/invoke";
import type { AppError, AsyncStatus } from "../../types/contracts";
import type { GenerateCommitPlanInput } from "../../types/commitPlan";
import type { CommitPlanDraft } from "./commitProposalModel";

export type CommitPlanSource = "rust" | "typescriptFallback";

interface CommitPlanState {
  data: CommitPlanDraft;
  error: AppError | null;
  source: CommitPlanSource;
  status: AsyncStatus;
}

export function useCommitPlan(
  input: GenerateCommitPlanInput,
  fallback: CommitPlanDraft,
): CommitPlanState {
  const [state, setState] = useState<CommitPlanState>(() => fallbackState(fallback));

  useEffect(() => {
    let active = true;
    if (!hasTauriRuntime()) {
      setState(fallbackState(fallback));
      return () => {
        active = false;
      };
    }
    setState({ data: fallback, error: null, source: "typescriptFallback", status: "loading" });
    generateCommitPlan(input)
      .then((plan) => {
        if (!active) return;
        setState({
          data: { excludedFiles: plan.excludedFiles, proposals: plan.proposals },
          error: null,
          source: "rust",
          status: "success",
        });
      })
      .catch((cause) => {
        if (!active) return;
        setState({
          data: fallback,
          error: toAppError(cause),
          source: "typescriptFallback",
          status: "error",
        });
      });
    return () => {
      active = false;
    };
  }, [fallback, input]);

  return state;
}

function fallbackState(data: CommitPlanDraft): CommitPlanState {
  return {
    data,
    error: null,
    source: "typescriptFallback",
    status: "success",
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
    code: "CommitPlanUnavailable",
    message: cause instanceof Error ? cause.message : "Unable to generate the Rust Commit Plan",
    recoverable: true,
  };
}
