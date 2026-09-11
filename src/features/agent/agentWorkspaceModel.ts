import type {
  AgentConversation,
  AgentConversationDetail,
  AgentHandoff,
  AgentProcess,
  AgentRun,
  AgentRunEvent,
  AgentTemplate,
  ProjectAgentBinding,
} from "../../types/agentWorkspace";

import type { DshConversation } from "../../types/dsh";
export type WorkspaceLoadStatus = "idle" | "loading" | "ready" | "error";

export interface AgentWorkspaceState {
  status: WorkspaceLoadStatus;
  templates: AgentTemplate[];
  bindings: ProjectAgentBinding[];
  conversations: AgentConversation[];
  activeBindingId?: string;
  activeConversationId?: string;
  detail?: AgentConversationDetail;
  dsh?: DshConversation;
  runs: AgentRun[];
  handoffs: AgentHandoff[];
  processes: Record<string, AgentProcess>;
  activeRun?: AgentRun;
  streamingText: string;
  error?: string;
}

export const initialAgentWorkspaceState: AgentWorkspaceState = {
  status: "idle",
  templates: [],
  bindings: [],
  conversations: [],
  runs: [],
  handoffs: [],
  processes: {},
  streamingText: "",
};

export type AgentWorkspaceAction =
  | { type: "loading" }
  | { type: "failed"; message: string }
  | { type: "catalogLoaded"; templates: AgentTemplate[]; bindings: ProjectAgentBinding[] }
  | { type: "bindingSelected"; bindingId: string; conversations: AgentConversation[] }
  | { type: "conversationListChanged"; conversations: AgentConversation[] }
  | {
      type: "conversationLoaded";
      detail: AgentConversationDetail;
      runs: AgentRun[];
      handoffs: AgentHandoff[];
      dsh?: DshConversation;
    }
  | { type: "runStarted"; run: AgentRun }
  | { type: "event"; event: AgentRunEvent }
  | { type: "processStopped"; bindingId: string }
  | { type: "handoffChanged"; handoff: AgentHandoff };

export function agentWorkspaceReducer(
  state: AgentWorkspaceState,
  action: AgentWorkspaceAction,
): AgentWorkspaceState {
  switch (action.type) {
    case "loading":
      return { ...state, status: "loading", error: undefined };
    case "failed":
      return { ...state, status: "error", error: action.message };
    case "catalogLoaded":
      return {
        ...state,
        status: "ready",
        templates: action.templates,
        bindings: action.bindings,
        error: undefined,
      };
    case "bindingSelected":
      return {
        ...state,
        activeBindingId: action.bindingId,
        conversations: action.conversations,
        activeConversationId: undefined,
        detail: undefined,
        dsh: undefined,
        runs: [],
        handoffs: [],
        activeRun: undefined,
        streamingText: "",
      };
    case "conversationListChanged":
      return { ...state, conversations: action.conversations };
    case "conversationLoaded":
      return {
        ...state,
        status: "ready",
        activeConversationId: action.detail.conversation.id,
        activeBindingId: action.detail.conversation.bindingId,
        detail: action.detail,
        conversations: upsertById(state.conversations, action.detail.conversation),
        dsh: action.dsh,
        runs: action.runs,
        handoffs: action.handoffs,
        activeRun: latestActiveRun(action.runs),
        streamingText: state.activeConversationId === action.detail.conversation.id && latestActiveRun(action.runs) ? state.streamingText : "",
        error: undefined,
      };
    case "runStarted":
      return { ...state, activeRun: action.run, streamingText: "", error: undefined };
    case "event":
      return applyRunEvent(state, action.event);
    case "processStopped": {
      const processes = { ...state.processes };
      delete processes[action.bindingId];
      return { ...state, processes };
    }
    case "handoffChanged":
      return { ...state, handoffs: upsertById(state.handoffs, action.handoff) };
  }
}

function applyRunEvent(
  state: AgentWorkspaceState,
  event: AgentRunEvent,
): AgentWorkspaceState {
  if (event.kind === "processStatus") {
    return {
      ...state,
      processes: { ...state.processes, [event.process.bindingId]: event.process },
    };
  }
  if (event.kind === "handoffStatus") {
    return { ...state, handoffs: upsertById(state.handoffs, event.handoff) };
  }
  if (event.kind === "messageDelta") {
    if (event.conversationId !== state.activeConversationId) return state;
    if (state.activeRun && event.runId !== state.activeRun.id) return state;
    return { ...state, streamingText: state.streamingText + event.text };
  }
  if (event.kind === "runStatus" || event.kind === "completed") {
    if (event.run.conversationId !== state.activeConversationId) return state;
    return {
      ...state,
      activeRun: event.run,
      runs: upsertById(state.runs, event.run),
      streamingText: event.kind === "completed" ? event.fullText : state.streamingText,
    };
  }
  if (event.kind === "error") {
    if (event.runId && state.activeRun && event.runId !== state.activeRun.id) return state;
    return { ...state, error: event.message };
  }
  return state;
}

function latestActiveRun(runs: AgentRun[]) {
  return runs.find((run) => ["pending", "running", "waiting"].includes(run.status));
}

function upsertById<T extends { id: string }>(items: T[], item: T) {
  return [item, ...items.filter((candidate) => candidate.id !== item.id)];
}
