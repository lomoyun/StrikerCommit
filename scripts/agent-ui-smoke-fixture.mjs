const agentMockExpression = `(() => {
    const now = "2026-08-17T00:00:00Z";
    const templates = [
      {
        id: "system-template",
        name: "Project Agent",
        description: "Built-in orchestrator",
        adapterKind: "inProcess",
        protocolVersion: "1",
        executable: "",
        arguments: [],
        capabilities: ["review"],
        defaultModel: "mock",
        isSystem: true,
        createdAt: now,
        updatedAt: now
      },
      {
        id: "worker-template",
        name: "Review Worker",
        description: "Protocol worker",
        adapterKind: "jsonLinesStdio",
        protocolVersion: "1",
        executable: "node",
        arguments: [],
        capabilities: ["review"],
        defaultModel: "mock",
        isSystem: false,
        createdAt: now,
        updatedAt: now
      }
    ];
    const bindings = [
      {
        id: "system-binding",
        templateId: "system-template",
        repositoryPath: "E:/demo/striker",
        displayName: "Project Agent",
        workingDirectory: "E:/demo/striker",
        argumentOverrides: [],
        environmentSecretRefs: [],
        permissions: ["readRepository"],
        enabled: true,
        restartPolicy: "never",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "worker-binding",
        templateId: "worker-template",
        repositoryPath: "E:/demo/striker",
        displayName: "Review Worker",
        workingDirectory: "E:/demo/striker",
        argumentOverrides: [],
        environmentSecretRefs: [],
        permissions: ["readRepository"],
        enabled: true,
        restartPolicy: "never",
        createdAt: now,
        updatedAt: now
      }
    ];
    const conversations = [
      {
        id: "main-conversation",
        repositoryPath: "E:/demo/striker",
        bindingId: "system-binding",
        kind: "orchestrator",
        title: "Project Agent",
        status: "active",
        createdAt: now,
        updatedAt: now
      },
      {
        id: "worker-conversation",
        repositoryPath: "E:/demo/striker",
        bindingId: "worker-binding",
        kind: "direct",
        title: "Review thread",
        status: "active",
        createdAt: now,
        updatedAt: now
      }
    ];
    const details = Object.fromEntries(conversations.map((conversation) => [
      conversation.id,
      {
        conversation,
        messages: [{
          id: "message-" + conversation.id,
          conversationId: conversation.id,
          role: "assistant",
          kind: "text",
          content: conversation.kind === "orchestrator"
            ? "Ready to route work with confirmation."
            : "Ready for direct review.",
          sequence: 1,
          createdAt: now
        }]
      }
    ]));
    window.__TAURI_INTERNALS__ = {
      invoke: async (command, args = {}) => {
        if (command === "list_agent_templates") return templates;
        if (command === "list_project_agents") return bindings;
        if (command === "list_agent_conversations") {
          return conversations.filter((item) => !args.bindingId || item.bindingId === args.bindingId);
        }
        if (command === "get_agent_conversation") return details[args.conversationId];
        if (command === "list_agent_runs" || command === "list_agent_handoffs") return [];
        throw new Error("Unhandled Agent smoke command: " + command);
      }
    };
    return true;
  })()`;

export async function installAgentMock(client, evaluate) {
  await evaluate(client, agentMockExpression);
}
