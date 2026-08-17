import { invokeCommand } from "./invoke";
import type { CommitSuggestion, GenerateCommitSuggestionInput } from "../../types/contracts";
import type { DeterministicCommitPlan, GenerateCommitPlanInput } from "../../types/commitPlan";

export function generateCommitPlan(input: GenerateCommitPlanInput): Promise<DeterministicCommitPlan> {
  return invokeCommand<DeterministicCommitPlan>("generate_commit_plan", { input });
}

export function generateCommitSuggestion(input: GenerateCommitSuggestionInput): Promise<CommitSuggestion> {
  return invokeCommand<CommitSuggestion>("generate_commit_suggestion", { input });
}
