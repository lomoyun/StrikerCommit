import { Channel, invoke } from '@tauri-apps/api/core';
import type { AgentConversation, AgentRun, AgentRunEvent, StartAgentRunInput } from '../../types/agentWorkspace';
import type { DshChoice, DshConversationView, DshResponses } from '../../types/dsh';

export const dshRequest = <K extends keyof DshResponses>(operation: K, input: object = {}) => invoke<DshResponses[K]>('dsh_request', { operation, input });
export const createDshConversation = (input: { repositoryPath: string; bindingId: string; title: string; choice?: DshChoice }) => invoke<AgentConversation>('create_dsh_conversation', { input });
export const openDshConversation = (repositoryPath: string, conversationId: string) => invoke<DshConversationView>('open_dsh_conversation', { repositoryPath, conversationId });
export const changeDshConversation = (input: { repositoryPath: string; conversationId: string; revision: number; title?: string; archived?: boolean }) => invoke<DshConversationView>('change_dsh_conversation', { input });
export function startDshRun(input: StartAgentRunInput & { reviewSessionId?: string; turnId?: string }, onEvent: (event: AgentRunEvent) => void) {
  const channel = new Channel<AgentRunEvent>(); channel.onmessage = onEvent;
  return invoke<AgentRun>('start_dsh_run', { input, onEvent: channel });
}
