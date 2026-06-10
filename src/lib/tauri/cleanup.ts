import { invokeCommand } from "./invoke";
import type { AnalyzeCleanupInput, CleanupSuggestion } from "../../types/contracts";

export function analyzeCleanup(input: AnalyzeCleanupInput): Promise<CleanupSuggestion[]> {
  return invokeCommand<CleanupSuggestion[]>("analyze_cleanup", { input });
}
