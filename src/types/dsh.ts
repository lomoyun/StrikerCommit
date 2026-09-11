import type { AgentConversationDetail } from './agentWorkspace';

export interface DshChoice { provider: string; model: string }
export interface DshUsage {
  calls: number; reportedCalls: number; complete: boolean;
  inputTokens: number | null; outputTokens: number | null; totalTokens: number | null;
  cacheReadTokens: number | null; cacheWriteTokens: number | null; reasoningTokens: number | null;
}
export interface DshMessage { id: string; sequence: number; role: string; text: string; usage: DshUsage | null; interrupted: boolean }
export interface DshConversation {
  sessionId: string; title: string; model?: string; provider?: string; messages: DshMessage[];
  sessionUsage: DshUsage; readOnlyReason: string; archived: boolean; revision: number; outcome?: string;
}
export interface DshConversationView { detail: AgentConversationDetail; native: DshConversation }
export interface DshModel { id: string; name?: string; contextWindow?: number; maxTokens?: number }
export interface DshProvider {
  id: string; name: string; namespace: string; revision: number; baseURL: string; api: string; apiKeyEnv: string;
  configuredModels: DshModel[]; models: DshModel[]; credential: { configured: boolean; writable: boolean };
}
export interface DshModelState {
  selected: DshChoice & { maxTokens: number }; revision: number; limitsRevision: number; providerRevision: number;
  modelLimits: Array<DshChoice & { maxTokens: number }>; providers: DshProvider[];
}
export interface DshPromptPreview { system: string; provider: string; model: string; sections: string[]; tools: string[]; defaultPersona: string }
export interface DshPromptState { mode: 'inherit' | 'persona' | 'complete'; text: string; revision: number; preview: DshPromptPreview }
export interface DshSaveResult { partial?: boolean; message?: string; provider?: string; ok?: boolean }
export interface DshResponses {
  modelState: DshModelState; modelConnection: DshSaveResult; modelSave: DshSaveResult; modelSelection: DshSaveResult;
  modelCatalog: { models: DshModel[]; message: string }; promptState: DshPromptState; promptPreview: DshPromptPreview; promptSave: DshSaveResult;
}
