import { invokeCommandWithTimeout } from "./invoke";
import type { CodexSessionSummary, ManualReviewSessionResult } from "../../types/contracts";

export function listCodexSessions(repositoryPath: string): Promise<CodexSessionSummary[]> {
  return invokeCommandWithTimeout<CodexSessionSummary[]>("list_codex_sessions", { repositoryPath }, 15000);
}

export function importLatestCodexSession(repositoryPath: string): Promise<ManualReviewSessionResult> {
  return invokeCommandWithTimeout<ManualReviewSessionResult>("import_latest_codex_session", { repositoryPath }, 45000);
}
