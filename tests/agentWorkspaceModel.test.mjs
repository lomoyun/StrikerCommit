import assert from "node:assert/strict";
import {
  agentWorkspaceReducer,
  initialAgentWorkspaceState,
} from "../.tmp/agent-workspace-test/src/features/agent/agentWorkspaceModel.js";

const conversation = {
  id: "conversation-1",
  repositoryPath: "repo",
  bindingId: "binding-1",
  kind: "direct",
  title: "Worker",
  status: "active",
  createdAt: "1",
  updatedAt: "1",
};
const run = {
  id: "run-1",
  conversationId: conversation.id,
  bindingId: conversation.bindingId,
  status: "running",
  input: "Review",
  limits: { timeoutMs: 1000, maxOutputChars: 1000 },
  startedAt: "1",
};

let state = {
  ...initialAgentWorkspaceState,
  status: "ready",
  activeBindingId: conversation.bindingId,
  activeConversationId: conversation.id,
  detail: { conversation, messages: [] },
  activeRun: run,
  runs: [run],
};

const duringStream = agentWorkspaceReducer({ ...state, streamingText: "first delta" }, {
  type: "conversationLoaded", detail: { conversation, messages: [] }, runs: [run], handoffs: [],
});
assert.equal(duringStream.streamingText, "first delta", "refreshing a running conversation preserves streamed content");

state = agentWorkspaceReducer(state, {
  type: "event",
  event: {
    kind: "messageDelta",
    runId: "stale-run",
    conversationId: conversation.id,
    text: "ignored",
  },
});
assert.equal(state.streamingText, "", "stale run events must be ignored");

state = agentWorkspaceReducer(state, {
  type: "event",
  event: {
    kind: "messageDelta",
    runId: run.id,
    conversationId: conversation.id,
    text: "accepted",
  },
});
assert.equal(state.streamingText, "accepted", "active run delta should be accumulated");

state = agentWorkspaceReducer(state, {
  type: "event",
  event: {
    kind: "processStatus",
    process: {
      id: "process-1",
      bindingId: conversation.bindingId,
      status: "idle",
      startedAt: "1",
    },
  },
});
assert.equal(state.processes["binding-1"].id, "process-1");

state = agentWorkspaceReducer(state, {
  type: "event",
  event: {
    kind: "completed",
    run: { ...run, status: "completed", endedAt: "2" },
    fullText: "done",
  },
});
assert.equal(state.activeRun.status, "completed");
assert.equal(state.streamingText, "done");

console.log("agentWorkspaceModel tests passed");
