import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { Buffer } from 'node:buffer';
import { setTimeout, clearTimeout } from 'node:timers';
import { moduleOf } from './modules.mjs';
import { runLedger } from './ledger.mjs';

export async function conversations(ctx, workspace, emit, callTool) {
  const ledger = await runLedger(workspace.cwd);
  const { summarizeUsage } = await moduleOf('@dsh-lite/web-app', 'src/usage.js');
  // The pi-ai adapter synthesizes all-zero counters when an endpoint omits usage.
  // Treat those as unreported in the desktop projection; preserve native logs.
  const usage = events => summarizeUsage(events.map(event => {
    const counters = event.data?.usage;
    return counters && ['inputTokens', 'outputTokens', 'totalTokens'].every(key => counters[key] === 0)
      ? { ...event, data: { ...event.data, usage: undefined } } : event;
  }));
  const { createChatRuntime } = await moduleOf('@dsh-lite/web-app', 'src/runtime.js');
  const { renderPrompt } = await moduleOf('@deepseek-ai/dsh-system-prompt', 'lib/index.js');
  const { changeSession } = await moduleOf('@dsh-lite/workspace', 'src/projects.js');
  const handles = new Map();
  const readRuntime = createChatRuntime(ctx, { cwd: workspace.cwd, timeoutMs: 180000, maxSessions: 32 });
  let active;
  function required(id) { if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(id)) throw error('DSH_INPUT', 'Invalid conversation identity'); }
  async function keep(id, handle) {
    handles.delete(id); handles.set(id, handle);
    while (handles.size > 32) {
      const oldest = [...handles.keys()].find(key => key !== active?.sessionId && key !== id);
      const evicted = handles.get(oldest); handles.delete(oldest);
      await ctx.parallel('session/flush', evicted.agent.session); await evicted.dispose();
    }
    return handle;
  }
  async function create(input) {
    required(input.sessionId);
    await workspace.store.ready;
    if (workspace.record(input.sessionId)) return open(input);
    const snapshot = await workspace.prepare(input);
    const handle = await ctx.agents.create({ sessionId: input.sessionId,
      meta: { cwd: workspace.cwd }, agentOptions: snapshot.options });
    await keep(input.sessionId, handle);
    const assembly = await handle.agent.ctx.systemPrompt.assemble();
    assembly.variables = { ...assembly.variables, ...snapshot.options, cwd: workspace.cwd };
    const system = renderPrompt(assembly);
    await workspace.store.update(data => {
      const row = data.sessions.find(s => s.id === input.sessionId);
      row.snapshot.system = system; row.visible = true; row.title = input.title || '新对话';
    });
    return open(input);
  }
  async function acquire(id) {
    if (handles.has(id)) return keep(id, handles.get(id));
    const record = await workspace.resumable(id);
    const handle = await ctx.agents.resume({ resumeSessionId: id, agentOptions: record.snapshot.options });
    return keep(id, handle);
  }
  async function open(input) {
    required(input.sessionId);
    const result = await readRuntime.open(input.sessionId);
    const events = await workspace.events(input.sessionId);
    const record = await workspace.requireRecord(input.sessionId);
    result.messages = events.filter(e => (e.type === 'user/message' && e.data.source?.kind === 'user') || e.type === 'assistant/message').map(e => {
      const message = e.type === 'user/message' ? e.data : e.data.message;
      return { id: `${input.sessionId}:${e.seq}`, sequence: e.seq, role: e.type === 'user/message' ? 'user' : 'assistant',
        text: message.content.filter(b => b.type === 'text').map(b => b.text).join(''),
        usage: e.type === 'assistant/message' ? usage([e]) : null, interrupted: Boolean(e.data.interrupted) };
    });
    return { ...result, sessionUsage: usage(events), archived: record.archived, revision: (await workspace.store.view()).revision };
  }
  async function run(input, requestId) {
    if (active) throw error('DSH_BUSY', '另一轮对话正在执行，请稍后再试');
    if (typeof input.prompt !== 'string' || !input.prompt.trim() || Buffer.byteLength(input.prompt) > 32768) throw error('DSH_INPUT', '消息和任务上下文合计上限为 32 KiB');
    const previous = ledger.previous(requestId, input);
    if (previous) return { ...await open(input), outcome: previous.status === 'running' ? 'interrupted' : previous.status };
    active = { requestId, sessionId: input.sessionId, agent: null, canceled: false };
    const disposers = []; let timer;
    try {
      const prior = await open(input);
      if (prior.readOnlyReason) throw error('DSH_READ_ONLY', prior.readOnlyReason);
      const { agent } = await acquire(input.sessionId); active.agent = agent;
      if (active.canceled) return { ...await open(input), outcome: 'canceled' };
      for (const definition of input.tools ?? []) disposers.push(agent.ctx.tools.register({ ...definition,
        output: { schema: {}, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        execute: (args, exec) => callTool(requestId, definition.name, args, exec.signal) }));
      disposers.push(ctx.on('session/event', (session, event) => {
        if (session.id !== input.sessionId) return;
        const chunk = event.type === 'assistant/chunk' && event.data.chunk;
        if (chunk?.type === 'text-delta') emit(requestId, { kind: 'delta', text: chunk.text });
      }));
      const before = agent.session.snapshotEvents().length;
      if (typeof input.titleHint === 'string' && input.titleHint.trim() && !agent.session.snapshotEvents().some(e => e.type === 'user/message' && e.data.source?.kind === 'user')) {
        await workspace.store.update(data => { const row = data.sessions.find(s => s.id === input.sessionId); if (!row.renamed) { row.title = input.titleHint.slice(0, 60); row.renamed = true; } });
      }
      await ledger.begin(requestId, input, before);
      if (active.canceled) { await ledger.finish(requestId, 'canceled'); return { ...await open(input), outcome: 'canceled' }; }
      timer = setTimeout(() => agent.cancel({ kind: 'hook', reason: 'Desktop timeout' }), Math.min(input.timeoutMs || 180000, 180000));
      agent.followup(createUserMessage({ content: [{ type: 'text', text: input.prompt }], source: { kind: 'user' } }));
      await agent.whenIdle();
      await ctx.parallel('session/flush', agent.session);
      const events = agent.session.snapshotEvents();
      const end = events.slice(before).findLast(e => e.type === 'turn/end');
      const success = ['completed', 'max-tokens'].includes(end?.data.reason.kind);
      await workspace.finish(input.sessionId, events, success);
      const outcome = success ? 'completed' : active.canceled || ['canceled', 'cancelled', 'aborted'].includes(end?.data.reason.kind) ? 'canceled' : 'failed';
      await ledger.finish(requestId, outcome);
      return { ...await open(input), outcome };
    } finally { clearTimeout(timer); for (const dispose of disposers) dispose(); active = null; }
  }
  return { create, open, run,
    cancel: input => { if (active?.requestId === input.requestId) { active.canceled = true; active.agent?.cancel({ kind: 'user' }); } return { ok: true }; },
    change: async input => { if (active?.sessionId === input.sessionId) throw error('DSH_BUSY', '请先停止当前对话，再修改会话'); await changeSession(workspace, { ...input, id: input.sessionId }); return open(input); },
    close: async () => { active?.agent?.cancel({ kind: 'disposed' }); for (const h of handles.values()) await h.dispose(); await readRuntime.close(); },
  };
}
function error(code, message) { return Object.assign(new Error(message), { code }); }
