import { invokeCommandWithTimeout } from "./invoke";
import type {
  CreateManualReviewSessionInput,
  ManualReviewSessionResult,
  RefreshReviewSessionInput,
  ReviewSessionFileDiff,
  ReviewSessionInsight,
  ReviewSessionInsightScope,
  ReviewSessionShellResult,
  ReviewSessionSummary,
  ReviewSessionTurnDetail,
  SessionTurn,
} from "../../types/contracts";

export function startManualReviewSession(input: CreateManualReviewSessionInput): Promise<ManualReviewSessionResult> {
  return invokeCommandWithTimeout<ManualReviewSessionResult>("start_manual_review_session", { input }, 30000);
}

export function refreshReviewSession(input: RefreshReviewSessionInput): Promise<ManualReviewSessionResult> {
  return invokeCommandWithTimeout<ManualReviewSessionResult>("refresh_review_session", { input }, 30000);
}

export function listReviewSessions(repositoryPath?: string): Promise<ReviewSessionSummary[]> {
  return invokeCommandWithTimeout<ReviewSessionSummary[]>("list_review_sessions", { repositoryPath }, 12000);
}

export function getReviewSession(reviewSessionId: string): Promise<ManualReviewSessionResult> {
  return invokeCommandWithTimeout<ManualReviewSessionResult>("get_review_session", { reviewSessionId }, 15000);
}

export function getReviewSessionShell(reviewSessionId: string): Promise<ReviewSessionShellResult> {
  return invokeCommandWithTimeout<ReviewSessionShellResult>("get_review_session_shell", { reviewSessionId }, 12000);
}

export function listReviewSessionTurns(reviewSessionId: string): Promise<SessionTurn[]> {
  return invokeCommandWithTimeout<SessionTurn[]>("list_review_session_turns", { reviewSessionId }, 12000);
}

export function getReviewSessionTurn(reviewSessionId: string, turnId: string): Promise<SessionTurn> {
  return invokeCommandWithTimeout<SessionTurn>("get_review_session_turn", { reviewSessionId, turnId }, 15000);
}

export function getReviewSessionTurnDetail(reviewSessionId: string, turnId: string): Promise<ReviewSessionTurnDetail> {
  return invokeCommandWithTimeout<ReviewSessionTurnDetail>("get_review_session_turn_detail", { reviewSessionId, turnId }, 15000);
}

export function getReviewSessionFileDiff(reviewSessionId: string, filePath: string, turnId?: string): Promise<ReviewSessionFileDiff> {
  return invokeCommandWithTimeout<ReviewSessionFileDiff>("get_review_session_file_diff", { reviewSessionId, filePath, turnId }, 15000);
}

export function getReviewSessionInsight(scope: ReviewSessionInsightScope): Promise<ReviewSessionInsight> {
  return invokeCommandWithTimeout<ReviewSessionInsight>("get_review_session_insight", { scope }, 15000);
}
