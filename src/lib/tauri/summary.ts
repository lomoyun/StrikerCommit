import { invokeCommand } from "./invoke";
import type { GenerateSummaryInput, SummaryResult } from "../../types/contracts";

export function generateSummary(input: GenerateSummaryInput): Promise<SummaryResult> {
  return invokeCommand<SummaryResult>("generate_summary", { input });
}
