import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";

import * as api from "../../lib/tauri/agentWorkspace";
import * as dshApi from "../../lib/tauri/dsh";
import type { DshChoice } from "../../types/dsh";
import type {
  AgentRunEvent,
  CreateAgentTemplateInput,
} from "../../types/agentWorkspace";
import {
  agentWorkspaceReducer,
  initialAgentWorkspaceState,
  type AgentWorkspaceState,
} from "./agentWorkspaceModel";

interface AgentWorkspaceActions {
  reload(): Promise<void>;
  selectBinding(bindingId: string): Promise<void>;
  selectConversation(conversationId: string): Promise<void>;
  newConversation(choice?: DshChoice): Promise<void>;
  changeConversation(change: { title?: string; archived?: boolean }): Promise<void>;
  send(message: string): Promise<boolean>;
  stopRun(): Promise<void>;
  startProcess(bindingId: string): Promise<void>;
  stopProcess(bindingId: string): Promise<void>;
  addAgent(template: CreateAgentTemplateInput, displayName: string): Promise<void>;
  proposeHandoff(targetBindingId: string, task: string): Promise<void>;
  confirmHandoff(handoffId: string): Promise<void>;
  rejectHandoff(handoffId: string): Promise<void>;
  adoptHandoff(handoffId: string): Promise<void>;
}

interface AgentWorkspaceContextValue {
  state: AgentWorkspaceState;
  actions: AgentWorkspaceActions;
}

const AgentWorkspaceContext = createContext<AgentWorkspaceContextValue | null>(null);

export function AgentWorkspaceProvider({
  children,
  repositoryPath,
  prepareMessage,
  initialConversationId,
  reviewSessionId, turnId,
}: {
  children: ReactNode;
  repositoryPath: string;
  prepareMessage?: (message: string, conversationId: string) => Promise<string>;
  initialConversationId?: string;
  reviewSessionId?: string; turnId?: string;
}) {
  const [state, dispatch] = useReducer(agentWorkspaceReducer, initialAgentWorkspaceState);
  const stateRef = useRef(state);
  const requestRef = useRef(0);
  const selectionRef = useRef(0);
  stateRef.current = state;

  const loadConversation = useCallback(async (conversationId: string) => {
    const request = ++requestRef.current;
    try {
    const [initialDetail, runs, handoffs] = await Promise.all([
      api.getAgentConversation(conversationId),
      api.listAgentRuns(conversationId),
      api.listAgentHandoffs(conversationId),
    ]);
    const binding = stateRef.current.bindings.find(item => item.id === initialDetail.conversation.bindingId);
    const template = stateRef.current.templates.find(item => item.id === binding?.templateId);
    const dsh = template?.adapterKind === "dsh" ? await dshApi.openDshConversation(repositoryPath, conversationId) : undefined;
    if (request !== requestRef.current) return;
    dispatch({ type: "conversationLoaded", detail: dsh?.detail ?? initialDetail, runs, handoffs, dsh: dsh?.native });
    } catch (error) { if (request === requestRef.current) dispatch({ type: "failed", message: errorMessage(error) }); }
  }, [repositoryPath]);

  const selectBinding = useCallback(
    async (bindingId: string) => {
      const selection = ++selectionRef.current; ++requestRef.current;
      try {
        const current = stateRef.current;
        const binding = current.bindings.find((item) => item.id === bindingId);
        if (!binding) return;
        const conversations = await api.listAgentConversations(repositoryPath, bindingId);
        if (selection !== selectionRef.current) return;
        dispatch({ type: "bindingSelected", bindingId, conversations });
        if (conversations[0]) await loadConversation(conversations[0].id);
      } catch (error) {
        dispatch({ type: "failed", message: errorMessage(error) });
      }
    },
    [loadConversation, repositoryPath],
  );

  const reload = useCallback(async () => {
    dispatch({ type: "loading" });
    try {
      const [templates, bindings] = await Promise.all([
        api.listAgentTemplates(),
        api.listProjectAgents(repositoryPath),
      ]);
      dispatch({ type: "catalogLoaded", templates, bindings });
      const previous = stateRef.current.activeBindingId;
      const preferredId = stateRef.current.activeConversationId ?? initialConversationId;
      const linked = preferredId ? await api.getAgentConversation(preferredId) : null;
      const active = bindings.find(item => item.id === linked?.conversation.bindingId) ?? bindings.find((item) => item.id === previous) ?? bindings[0];
      if (active) {
        stateRef.current = { ...stateRef.current, templates, bindings };
        if (linked && linked.conversation.bindingId === active.id) {
          const conversations = await api.listAgentConversations(repositoryPath, active.id);
          dispatch({ type: "bindingSelected", bindingId: active.id, conversations });
          await loadConversation(linked.conversation.id);
        } else await selectBinding(active.id);
      }
    } catch (error) {
      dispatch({ type: "failed", message: errorMessage(error) });
    }
  }, [repositoryPath, selectBinding, initialConversationId, loadConversation]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const handleEvent = useCallback(
    (event: AgentRunEvent) => {
      dispatch({ type: "event", event });
      if (event.kind === "completed" || event.kind === "error") {
        const conversationId = stateRef.current.activeConversationId;
        if (conversationId) void loadConversation(conversationId);
      }
    },
    [loadConversation],
  );

  const perform = useCallback(async <T,>(work: () => Promise<T>) => {
    try {
      return await work();
    } catch (error) {
      dispatch({ type: "failed", message: errorMessage(error) });
      return undefined;
    }
  }, []);

  const actions = useMemo<AgentWorkspaceActions>(
    () => ({
      reload,
      selectBinding,
      selectConversation: loadConversation,
      async newConversation(choice) {
        const current = stateRef.current;
        const binding = current.bindings.find((item) => item.id === current.activeBindingId);
        if (!binding) return;
        const conversation = await perform(() => binding.templateId === "agent-template-dsh-lite" ? dshApi.createDshConversation({ repositoryPath, bindingId: binding.id, title: "新对话", choice }) : api.createAgentConversation({
          repositoryPath,
          bindingId: binding.id,
          kind: "direct",
          title: "Conversation " + (current.conversations.length + 1),
        }));
        if (!conversation || stateRef.current.activeBindingId !== binding.id) return;
        dispatch({
          type: "bindingSelected",
          bindingId: binding.id,
          conversations: [conversation, ...current.conversations],
        });
        await loadConversation(conversation.id);
      },
      async changeConversation(change) {
        const current = stateRef.current;
        if (!current.dsh || !current.activeConversationId) return;
        const view = await perform(() => dshApi.changeDshConversation({ repositoryPath, conversationId: current.activeConversationId!, revision: current.dsh!.revision, ...change }));
        if (view) {
          await loadConversation(view.detail.conversation.id);
          const conversations = await api.listAgentConversations(repositoryPath, view.detail.conversation.bindingId);
          if (stateRef.current.activeBindingId === view.detail.conversation.bindingId) dispatch({ type: "conversationListChanged", conversations });
        }
      },
      async send(message) {
        const current = stateRef.current;
        if (!current.activeConversationId || !current.activeBindingId) return false;
        const conversationId = current.activeConversationId;
        const bindingId = current.activeBindingId;
        const isDsh = current.bindings.find(item => item.id === bindingId)?.templateId === "agent-template-dsh-lite";
        const run = await perform(async () => (isDsh ? dshApi.startDshRun : api.startAgentRun)(
          {
            conversationId,
            bindingId,
            ...(isDsh ? { reviewSessionId, turnId } : {}),
            message: prepareMessage ? await prepareMessage(message, conversationId) : message,
          },
          handleEvent,
        ));
        if (!run) return false;
        dispatch({ type: "runStarted", run });
        await loadConversation(conversationId);
        return true;
      },
      async stopRun() {
        const run = stateRef.current.activeRun;
        if (run) await perform(() => api.cancelAgentRun(run.id));
      },
      async startProcess(bindingId) {
        const process = await perform(() => api.startAgentProcess(bindingId));
        if (!process) return;
        dispatch({ type: "event", event: { kind: "processStatus", process } });
      },
      async stopProcess(bindingId) {
        const stopped = await perform(() => api.stopAgentProcess(bindingId).then(() => true));
        if (!stopped) return;
        dispatch({ type: "processStopped", bindingId });
      },
      async addAgent(template, displayName) {
        const created = await api.createAgentTemplate(template);
        await api.upsertProjectAgent({
          templateId: created.id,
          repositoryPath,
          displayName,
          workingDirectory: repositoryPath,
          argumentOverrides: [],
          environmentSecretRefs: [],
          permissions: ["readRepository"],
          enabled: true,
          restartPolicy: "never",
        });
        await reload();
      },
      async proposeHandoff(targetBindingId, task) {
        const conversationId = stateRef.current.activeConversationId;
        if (!conversationId) return;
        const handoff = await perform(() =>
          api.proposeAgentHandoff(conversationId, targetBindingId, task),
        );
        if (!handoff) return;
        dispatch({ type: "handoffChanged", handoff });
      },
      async confirmHandoff(handoffId) {
        const handoff = await perform(() => api.confirmAgentHandoff(handoffId, handleEvent));
        if (!handoff) return;
        dispatch({ type: "handoffChanged", handoff });
      },
      async rejectHandoff(handoffId) {
        const handoff = await perform(() => api.updateAgentHandoff(handoffId, "rejected"));
        if (!handoff) return;
        dispatch({ type: "handoffChanged", handoff });
      },
      async adoptHandoff(handoffId) {
        const adopted = await perform(() => api.adoptAgentHandoff(handoffId));
        if (!adopted) return;
        const conversationId = stateRef.current.activeConversationId;
        if (conversationId) await loadConversation(conversationId);
      },
    }),
    [handleEvent, loadConversation, perform, reload, repositoryPath, selectBinding, prepareMessage, reviewSessionId, turnId],
  );

  return (
    <AgentWorkspaceContext.Provider value={{ state, actions }}>
      {children}
    </AgentWorkspaceContext.Provider>
  );
}

export function useAgentWorkspace() {
  const value = useContext(AgentWorkspaceContext);
  if (!value) throw new Error("useAgentWorkspace must be used inside AgentWorkspaceProvider");
  return value;
}

function errorMessage(error: unknown) {
  if (typeof error === "object" && error && "message" in error) {
    return String((error as { message: unknown }).message);
  }
  return String(error);
}
