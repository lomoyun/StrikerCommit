/* global URLSearchParams */

export type ReviewContextView = "tasks" | "overview" | "session" | "changes" | "agent";

export interface ReviewContext {
  taskId?: string;
  conversationId?: string;
  commitProposalId?: string;
  filePath?: string;
  sessionId?: string;
  turnId?: string;
  view: ReviewContextView;
}

export interface ReviewContextOptions {
  commitProposalIds?: string[];
  filePaths?: string[];
  sessionIds?: string[];
  turnIds?: string[];
}

export type PartialReviewContext = Partial<ReviewContext>;

export const reviewContextPreferenceKey = "adw.reviewContext";

const defaultReviewContext: ReviewContext = { view: "overview" };

export function decodeReviewContextSearch(search: string): PartialReviewContext {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  return compactReviewContext({
    taskId: params.get("taskId") ?? undefined,
    conversationId: params.get("conversationId") ?? undefined,
    commitProposalId: params.get("commitProposalId") ?? undefined,
    filePath: params.get("filePath") ?? undefined,
    sessionId: params.get("sessionId") ?? undefined,
    turnId: params.get("turnId") ?? undefined,
    view: isReviewContextView(params.get("view")) ? params.get("view") as ReviewContextView : undefined,
  });
}

export function encodeReviewContextSearch(context: ReviewContext, existingSearch = ""): string {
  const params = new URLSearchParams(existingSearch.startsWith("?") ? existingSearch.slice(1) : existingSearch);
  params.set("view", context.view);
  setOptionalParam(params, "taskId", context.taskId);
  setOptionalParam(params, "conversationId", context.conversationId);
  setOptionalParam(params, "sessionId", context.sessionId);
  setOptionalParam(params, "turnId", context.turnId);
  setOptionalParam(params, "filePath", context.filePath);
  setOptionalParam(params, "commitProposalId", context.commitProposalId);
  const value = params.toString();
  return value ? `?${value}` : "";
}

export function parseStoredReviewContext(value: string | null): PartialReviewContext {
  if (!value) return {};
  try {
    const parsed = JSON.parse(value) as PartialReviewContext;
    return compactReviewContext({
      taskId: typeof parsed.taskId === "string" ? parsed.taskId : undefined,
      conversationId: typeof parsed.conversationId === "string" ? parsed.conversationId : undefined,
      commitProposalId: typeof parsed.commitProposalId === "string" ? parsed.commitProposalId : undefined,
      filePath: typeof parsed.filePath === "string" ? parsed.filePath : undefined,
      sessionId: typeof parsed.sessionId === "string" ? parsed.sessionId : undefined,
      turnId: typeof parsed.turnId === "string" ? parsed.turnId : undefined,
      view: isReviewContextView(parsed.view) ? parsed.view : undefined,
    });
  } catch {
    return {};
  }
}

export function serializeReviewContext(context: ReviewContext): string {
  return JSON.stringify(compactReviewContext(context));
}

export function sanitizeReviewContext(context: PartialReviewContext, options: ReviewContextOptions = {}): ReviewContext {
  const view = isReviewContextView(context.view) ? context.view : defaultReviewContext.view;
  return compactReviewContext({
    taskId: context.taskId,
    conversationId: context.conversationId,
    commitProposalId: keepIfAllowed(context.commitProposalId, options.commitProposalIds),
    filePath: keepIfAllowed(context.filePath, options.filePaths),
    sessionId: keepIfAllowed(context.sessionId, options.sessionIds),
    turnId: keepIfAllowed(context.turnId, options.turnIds),
    view,
  }) as ReviewContext;
}

export function mergeReviewContext(base: ReviewContext, patch: PartialReviewContext, options?: ReviewContextOptions): ReviewContext {
  return sanitizeReviewContext({ ...base, ...patch }, options);
}

export function selectedTurnIdFromContext(context: ReviewContext): string {
  return context.turnId ?? "all";
}

export function reviewContextsEqual(first: ReviewContext, second: ReviewContext): boolean {
  return first.view === second.view
    && first.taskId === second.taskId
    && first.conversationId === second.conversationId
    && first.sessionId === second.sessionId
    && first.turnId === second.turnId
    && first.filePath === second.filePath
    && first.commitProposalId === second.commitProposalId;
}

export function isReviewContextView(value: string | null | undefined): value is ReviewContextView {
  return value === "tasks" || value === "overview" || value === "session" || value === "changes" || value === "agent";
}

function setOptionalParam(params: URLSearchParams, key: string, value?: string) {
  if (value) {
    params.set(key, value);
    return;
  }
  params.delete(key);
}

function keepIfAllowed(value: string | undefined, allowed?: string[]) {
  if (!value) return undefined;
  if (!allowed) return value;
  return allowed.includes(value) ? value : undefined;
}

function compactReviewContext<T extends PartialReviewContext>(context: T): T {
  return Object.fromEntries(Object.entries(context).filter(([, value]) => value !== undefined && value !== "")) as T;
}
