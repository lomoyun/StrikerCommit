import { Channel, invoke } from "@tauri-apps/api/core";
import type {
  AgentConversation,
  AgentConversationDetail,
  AgentHandoff,
  AgentHandoffStatus,
  AgentMessageRecord,
  AgentProcess,
  AgentRun,
  AgentRunEvent,
  AgentTemplate,
  CreateAgentConversationInput,
  CreateAgentTemplateInput,
  ProjectAgentBinding,
  StartAgentRunInput,
  UpsertProjectAgentBindingInput,
} from "../../types/agentWorkspace";

export const listAgentTemplates = () => invoke<AgentTemplate[]>("list_agent_templates");

export const createAgentTemplate = (input: CreateAgentTemplateInput) =>
  invoke<AgentTemplate>("create_agent_template", { input });

export const listProjectAgents = (repositoryPath: string) =>
  invoke<ProjectAgentBinding[]>("list_project_agents", { repositoryPath });

export const upsertProjectAgent = (input: UpsertProjectAgentBindingInput) =>
  invoke<ProjectAgentBinding>("upsert_project_agent", { input });

export const removeProjectAgent = (bindingId: string) =>
  invoke<void>("remove_project_agent", { bindingId });

export const listAgentConversations = (repositoryPath: string, bindingId?: string) =>
  invoke<AgentConversation[]>("list_agent_conversations", { repositoryPath, bindingId });

export const createAgentConversation = (input: CreateAgentConversationInput) =>
  invoke<AgentConversation>("create_agent_conversation", { input });

export const getAgentConversation = (conversationId: string) =>
  invoke<AgentConversationDetail>("get_agent_conversation", { conversationId });

export const cloneAgentConversation = (conversationId: string) =>
  invoke<AgentConversationDetail>("clone_agent_conversation", { conversationId });

export const startAgentProcess = (bindingId: string) =>
  invoke<AgentProcess>("start_agent_process", { bindingId });

export const stopAgentProcess = (bindingId: string) =>
  invoke<void>("stop_agent_process", { bindingId });

export async function startAgentRun(
  input: StartAgentRunInput,
  onEvent: (event: AgentRunEvent) => void,
) {
  const channel = new Channel<AgentRunEvent>();
  channel.onmessage = onEvent;
  return invoke<AgentRun>("start_agent_run", { input, onEvent: channel });
}

export const cancelAgentRun = (runId: string) =>
  invoke<void>("cancel_agent_run", { runId });

export const listAgentRuns = (conversationId: string) =>
  invoke<AgentRun[]>("list_agent_runs", { conversationId });

export const proposeAgentHandoff = (
  sourceConversationId: string,
  targetBindingId: string,
  task: string,
  contextReferences: string[] = [],
) =>
  invoke<AgentHandoff>("propose_agent_handoff", {
    input: { sourceConversationId, targetBindingId, task, contextReferences },
  });

export async function confirmAgentHandoff(
  handoffId: string,
  onEvent: (event: AgentRunEvent) => void,
) {
  const channel = new Channel<AgentRunEvent>();
  channel.onmessage = onEvent;
  return invoke<AgentHandoff>("confirm_agent_handoff", {
    input: { handoffId },
    onEvent: channel,
  });
}

export const updateAgentHandoff = (handoffId: string, status: AgentHandoffStatus) =>
  invoke<AgentHandoff>("update_agent_handoff", { handoffId, status });

export const listAgentHandoffs = (conversationId: string) =>
  invoke<AgentHandoff[]>("list_agent_handoffs", { conversationId });

export const adoptAgentHandoff = (handoffId: string) =>
  invoke<AgentMessageRecord>("adopt_agent_handoff", { handoffId });
