import { invokeCommand } from "./invoke";
import type {
  CreateManualReviewSessionInput,
  ManualReviewSessionResult,
  RefreshReviewSessionInput,
  ReviewSessionSummary,
  SessionTurn,
} from "../../types/contracts";

export function startManualReviewSession(input: CreateManualReviewSessionInput): Promise<ManualReviewSessionResult> {
  return invokeCommand<ManualReviewSessionResult>("start_manual_review_session", { input });
}

export function refreshReviewSession(input: RefreshReviewSessionInput): Promise<ManualReviewSessionResult> {
  return invokeCommand<ManualReviewSessionResult>("refresh_review_session", { input });
}

export function listReviewSessions(repositoryPath?: string): Promise<ReviewSessionSummary[]> {
  return invokeCommand<ReviewSessionSummary[]>("list_review_sessions", { repositoryPath });
}

export function getReviewSession(reviewSessionId: string): Promise<ManualReviewSessionResult> {
  return invokeCommand<ManualReviewSessionResult>("get_review_session", { reviewSessionId });
}

export function listReviewSessionTurns(reviewSessionId: string): Promise<SessionTurn[]> {
  return invokeCommand<SessionTurn[]>("list_review_session_turns", { reviewSessionId });
}

export function getReviewSessionTurn(reviewSessionId: string, turnId: string): Promise<SessionTurn> {
  return invokeCommand<SessionTurn>("get_review_session_turn", { reviewSessionId, turnId });
}
