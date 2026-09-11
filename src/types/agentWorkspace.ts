export interface AgentTemplate {
  id: string;
  name: string;
  description: string;
  adapterKind: string;
  protocolVersion: string;
  executable: string;
  arguments: string[];
  capabilities: string[];
  defaultModel?: string;
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAgentTemplateInput {
  name: string;
  description: string;
  executable: string;
  arguments: string[];
  capabilities: string[];
  defaultModel?: string;
}

export type AgentRestartPolicy = "never" | "onFailure";

export interface ProjectAgentBinding {
  id: string;
  templateId: string;
  repositoryPath: string;
  displayName: string;
  workingDirectory: string;
  argumentOverrides: string[];
  environmentSecretRefs: string[];
  permissions: string[];
  enabled: boolean;
  restartPolicy: AgentRestartPolicy;
  createdAt: string;
  updatedAt: string;
}

export interface UpsertProjectAgentBindingInput {
  id?: string;
  templateId: string;
  repositoryPath: string;
  displayName: string;
  workingDirectory: string;
  argumentOverrides: string[];
  environmentSecretRefs: string[];
  permissions: string[];
  enabled: boolean;
  restartPolicy: AgentRestartPolicy;
}

export type AgentProcessStatus =
  | "starting"
  | "idle"
  | "running"
  | "waiting"
  | "failed"
  | "stopped"
  | "interrupted";

export interface AgentProcess {
  id: string;
  bindingId: string;
  pid?: number;
  status: AgentProcessStatus;
  protocolVersion?: string;
  startedAt: string;
  endedAt?: string;
  exitCode?: number;
  stopReason?: string;
  lastHeartbeatAt?: string;
}

export type AgentConversationKind = "orchestrator" | "direct" | "cloned";
export type AgentConversationStatus = "active" | "readOnly" | "archived";

export interface AgentConversation {
  id: string;
  repositoryPath: string;
  bindingId: string;
  kind: AgentConversationKind;
  title: string;
  status: AgentConversationStatus;
  parentConversationId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAgentConversationInput {
  repositoryPath: string;
  bindingId: string;
  kind: AgentConversationKind;
  title: string;
  parentConversationId?: string;
}

export type AgentMessageRole = "user" | "assistant" | "system" | "agent";
export type AgentMessageKind = "text" | "processReconnected" | "handoff" | "error";

export interface AgentMessageRecord {
  id: string;
  conversationId: string;
  role: AgentMessageRole;
  kind: AgentMessageKind;
  content: string;
  sequence: number;
  runId?: string;
  handoffId?: string;
  createdAt: string;
}

export interface AgentConversationDetail {
  conversation: AgentConversation;
  messages: AgentMessageRecord[];
}

export type AgentRunStatus = "pending" | "running" | "waiting" | "completed" | "failed" | "canceled";

export interface AgentRunLimits {
  timeoutMs: number;
  maxOutputChars: number;
}

export interface AgentRun {
  id: string;
  conversationId: string;
  bindingId: string;
  processId?: string;
  status: AgentRunStatus;
  input: string;
  limits: AgentRunLimits;
  resultSummary?: string;
  stopReason?: string;
  startedAt: string;
  endedAt?: string;
}

export type AgentHandoffStatus =
  | "proposed"
  | "confirmed"
  | "running"
  | "completed"
  | "failed"
  | "canceled"
  | "rejected";

export interface AgentHandoff {
  id: string;
  sourceConversationId: string;
  targetBindingId: string;
  targetConversationId?: string;
  runId?: string;
  task: string;
  contextReferences: string[];
  status: AgentHandoffStatus;
  resultSummary?: string;
  artifactReferences: string[];
  createdAt: string;
  updatedAt: string;
}

export type AgentRunEvent =
  | { kind: "processStatus"; process: AgentProcess }
  | { kind: "messageDelta"; runId: string; conversationId: string; text: string }
  | { kind: "toolActivity"; runId: string; name: string; status: string; summary: string }
  | { kind: "runStatus"; run: AgentRun }
  | { kind: "handoffStatus"; handoff: AgentHandoff }
  | { kind: "completed"; run: AgentRun; fullText: string }
  | { kind: "error"; runId?: string; code: string; message: string; recoverable: boolean };

export interface StartAgentRunInput {
  conversationId: string;
  bindingId: string;
  message: string;
  limits?: AgentRunLimits;
}
