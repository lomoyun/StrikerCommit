import { invokeCommand } from "./invoke";
import type { CommitSuggestion, GenerateCommitSuggestionInput } from "../../types/contracts";

export function generateCommitSuggestion(input: GenerateCommitSuggestionInput): Promise<CommitSuggestion> {
  return invokeCommand<CommitSuggestion>("generate_commit_suggestion", { input });
}
