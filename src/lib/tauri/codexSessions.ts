import { invokeCommand } from "./invoke";
import type { CodexSessionSummary, ManualReviewSessionResult } from "../../types/contracts";

export function listCodexSessions(repositoryPath: string): Promise<CodexSessionSummary[]> {
  return invokeCommand<CodexSessionSummary[]>("list_codex_sessions", { repositoryPath });
}

export function importLatestCodexSession(repositoryPath: string): Promise<ManualReviewSessionResult> {
  return invokeCommand<ManualReviewSessionResult>("import_latest_codex_session", { repositoryPath });
}
