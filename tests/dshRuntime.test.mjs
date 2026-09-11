import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { mkdtemp, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline';
import process from 'node:process';
import { setTimeout, clearTimeout } from 'node:timers';
import { setTimeout as delay } from 'node:timers/promises';

export async function client(home, onEvent, entry = resolve(process.env.DSH_TEST_ENTRY ?? 'runtime/dsh/main.mjs')) {
  const child = spawn(process.env.DSH_TEST_NODE ?? process.execPath, [entry, home], {
    windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
    env: Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^(DSH_|ADW_LLM_|DEEPSEEK_)/.test(key))),
  });
  let count = 0; const pending = new Map(); const events = [];
  let readyResolve, readyReject;
  const ready = new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
  const reader = createInterface({ input: child.stdout });
  child.stderr.resume();
  reader.on('line', line => {
    const message = JSON.parse(line);
    if (message.ready) { readyResolve(); return; }
    if (!message.id && message.error) { readyReject(message.error); return; }
    if (message.event) { events.push(message); onEvent?.(message, child); return; }
    const entry = pending.get(message.id); pending.delete(message.id);
    if (message.error) entry?.reject(Object.assign(new Error(message.error.message), message.error));
    else entry?.resolve(message.data);
  });
  child.on('exit', () => { readyReject(new Error('Runtime exited')); for (const entry of pending.values()) entry.reject(new Error('Runtime exited')); });
  const watchdog = setTimeout(() => child.kill(), 55000); watchdog.unref();
  try { await ready; } catch (error) { child.kill(); clearTimeout(watchdog); throw error; }
  function call(operation, input = {}, id = String(++count)) {
    const result = new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    child.stdin.write(JSON.stringify({ version: 1, id, operation, input }) + '\n');
    return result;
  }
  return { call, events, child, async close() { clearTimeout(watchdog); if (child.exitCode === null && child.signalCode === null) { const done = once(child, 'exit'); child.stdin.end(); await done; } } };
}

test('DSH desktop: model settings, native streaming, snapshots, restart, usage, conflicts and no duplicate history', { timeout: 60000 }, async () => {
  await mkdir('.tmp/dsh-integration', { recursive: true });
  const home = await mkdtemp(resolve('.tmp/dsh-integration/test-'));
  const requests = [];
  const server = createServer(async (request, response) => {
    let text = ''; for await (const part of request) text += part;
    const body = JSON.parse(text); requests.push(body);
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const chunk = (delta, reason = null) => ({ id: 'fixture', object: 'chat.completion.chunk', model: 'fixture', created: 1,
      choices: [{ index: 0, delta, finish_reason: reason }] });
    response.write(`data: ${JSON.stringify(chunk({ role: 'assistant', content: 'DSH 回应' }))}\n\n`);
    response.write(`data: ${JSON.stringify(chunk({}, 'stop'))}\n\n`);
    response.end(`data: ${JSON.stringify({ ...chunk({}, 'stop'), choices: [], usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120, prompt_tokens_details: { cached_tokens: 40 } } })}\n\ndata: [DONE]\n\n`);
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  let c;
  try {
    c = await client(home);
    const state = await c.call('modelState');
    const saved = await c.call('modelConnection', { name: '测试连接', api: 'openai-completions', baseURL: `http://127.0.0.1:${server.address().port}/v1`,
      apiKey: 'fixture-only-key', modelId: 'fixture', contextWindow: 65536, maxTokens: 1024, revision: state.providerRevision });
    const configured = await c.call('modelState');
    assert.ok(!JSON.stringify(configured).includes('fixture-only-key'));
    await c.call('modelSelection', { provider: saved.provider, model: 'fixture', revision: configured.revision });
    const prompt = await c.call('promptState');
    await c.call('promptSave', { mode: 'persona', text: '原始角色说明', revision: prompt.revision });
    const input = { sessionId: 'desktop-fixture', title: '中文对话' };
    const created = await c.call('conversationCreate', input);
    assert.equal(created.messages.length, 0);
    const result = await c.call('run', { ...input, prompt: '需求'.repeat(5000), tools: [] }, 'first-run');
    assert.equal(result.outcome, 'completed');
    assert.equal(result.messages.length, 2);
    assert.equal(result.sessionUsage.totalTokens, 120);
    assert.ok(c.events.some(e => e.event.kind === 'delta' && e.event.text === 'DSH 回应'));
    const originalSystem = requests[0].messages.find(m => m.role === 'system').content;
    assert.ok(originalSystem.includes('原始角色说明'));
    const currentPrompt = await c.call('promptState');
    await c.call('promptSave', { mode: 'persona', text: '更新后的角色', revision: currentPrompt.revision });
    await assert.rejects(c.call('promptSave', { mode: 'persona', text: '冲突内容', revision: currentPrompt.revision }), { code: 'SETTINGS_CONFLICT' });
    await c.close(); c = await client(home);
    const history = await c.call('conversationOpen', input);
    assert.equal(history.messages.length, 2); assert.equal(requests.length, 1);
    const repeated = await c.call('run', { ...input, prompt: '需求'.repeat(5000), tools: [] }, 'first-run');
    assert.equal(repeated.outcome, 'completed'); assert.equal(requests.length, 1);
    await assert.rejects(c.call('run', { ...input, prompt: '改写已使用的请求' }, 'first-run'), { code: 'DSH_DUPLICATE' });
    const next = await c.call('run', { ...input, prompt: '继续', tools: [] });
    assert.equal(next.outcome, 'completed'); assert.equal(next.messages.length, 4);
    assert.equal(next.sessionUsage.totalTokens, 240);
    assert.equal(requests[1].messages.find(m => m.role === 'system').content, originalSystem);
    const archived = await c.call('conversationChange', { ...input, archived: true, revision: next.revision });
    assert.ok(archived.readOnlyReason);
    await assert.rejects(c.call('run', { ...input, prompt: '归档后不能发送' }), { code: 'DSH_READ_ONLY' });
    await c.call('conversationChange', { ...input, archived: false, title: '恢复的对话', revision: archived.revision });
    const final = await c.call('conversationOpen', input);
    assert.equal(final.title, '恢复的对话'); assert.equal(final.messages.length, 4);
    await assert.rejects(c.call('run', { ...input, prompt: '字'.repeat(11000) }), { code: 'DSH_INPUT' });
  } finally { await c?.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

test('DSH desktop: owned home, tools, cancellation, busy scope, provider failure and crash without replay', { timeout: 60000 }, async () => {
  await mkdir('.tmp/dsh-integration', { recursive: true });
  const home = await mkdtemp(resolve('.tmp/dsh-integration/recovery-')); const requests = [];
  const server = createServer(async (request, response) => {
    let text = ''; for await (const part of request) text += part;
    const body = JSON.parse(text); requests.push(body);
    const prompt = body.messages.findLast(m => m.role === 'user')?.content;
    if (prompt === 'fail') { response.writeHead(400, { 'Content-Type': 'application/json' }); response.end(JSON.stringify({ error: { message: 'fixture error', type: 'invalid_request_error' } })); return; }
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const chunk = (delta, reason = null) => ({ id: 'fixture', object: 'chat.completion.chunk', model: 'fixture', created: 1, choices: [{ index: 0, delta, finish_reason: reason }] });
    if (prompt === 'slow') { response.write(`data: ${JSON.stringify(chunk({ role: 'assistant', content: 'partial' }))}\n\n`); return; }
    if (prompt === 'tool' && body.messages.at(-1).role !== 'tool') {
      response.write(`data: ${JSON.stringify(chunk({ role: 'assistant', tool_calls: [{ index: 0, id: 'call_fixture', type: 'function', function: { name: 'get_repository_status', arguments: '{}' } }] }))}\n\n`);
      response.end(`data: ${JSON.stringify(chunk({}, 'tool_calls'))}\n\ndata: [DONE]\n\n`); return;
    }
    response.write(`data: ${JSON.stringify(chunk({ role: 'assistant', content: 'recovered' }))}\n\n`);
    response.end(`data: ${JSON.stringify(chunk({}, 'stop'))}\n\ndata: [DONE]\n\n`);
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening'); let c;
  async function wait(predicate) { for (let i = 0; i < 100; i++) { if (predicate()) return; await delay(50); } throw new Error('Fixture did not receive event'); }
  const onEvent = (message, child) => { if (message.event.kind === 'tool') child.stdin.write(JSON.stringify({ version: 1, id: 'tool-reply', operation: 'toolResult', input: { toolId: message.event.toolId, result: { branch: 'fixture', writeAllowed: false } } }) + '\n'); };
  try {
    c = await client(home, onEvent);
    await assert.rejects(client(home), { code: 'DSH_BOOT' });
    const state = await c.call('modelState');
    const saved = await c.call('modelConnection', { name: '恢复测试', api: 'openai-completions', baseURL: `http://127.0.0.1:${server.address().port}/v1`, apiKey: 'fixture-only', modelId: 'fixture', contextWindow: 65536, maxTokens: 1024, revision: state.providerRevision });
    await c.call('modelSelection', { provider: saved.provider, model: 'fixture', revision: (await c.call('modelState')).revision });
    const input = { sessionId: 'recovery-conversation' }; const created = await c.call('conversationCreate', input);
    const pending = c.call('run', { ...input, prompt: 'slow' }, 'cancel-target');
    await wait(() => c.events.some(e => e.id === 'cancel-target' && e.event.kind === 'delta'));
    await assert.rejects(c.call('run', { ...input, prompt: 'must not run' }), { code: 'DSH_BUSY' });
    await assert.rejects(c.call('conversationChange', { ...input, archived: true, revision: created.revision }), { code: 'DSH_BUSY' });
    await c.call('cancel', { requestId: 'cancel-target' }); assert.equal((await pending).outcome, 'canceled');
    const tool = await c.call('run', { ...input, prompt: 'tool', tools: [{ name: 'get_repository_status', description: 'Read the scoped repository', parameters: { type: 'object', properties: {} } }] });
    assert.equal(tool.outcome, 'completed'); assert.ok(requests.some(r => r.messages.some(m => m.role === 'tool' && m.content.includes('fixture'))));
    assert.equal(tool.sessionUsage.totalTokens, null);
    const failed = await c.call('run', { ...input, prompt: 'fail' }, 'failure-target'); assert.equal(failed.outcome, 'failed');
    const failedCount = requests.length;
    assert.equal((await c.call('run', { ...input, prompt: 'fail' }, 'failure-target')).outcome, 'failed'); assert.equal(requests.length, failedCount);
    const after = await c.call('run', { ...input, prompt: 'continue' }); assert.equal(after.outcome, 'completed');
    const lost = c.call('run', { ...input, prompt: 'slow' }, 'crash-target'); const rejected = assert.rejects(lost, /Runtime exited/);
    await wait(() => c.events.some(e => e.id === 'crash-target' && e.event.kind === 'delta'));
    c.child.kill(); await rejected; await c.close();
    const count = requests.length; c = await client(home, onEvent);
    const interrupted = await c.call('run', { ...input, prompt: 'slow' }, 'crash-target'); assert.equal(interrupted.outcome, 'interrupted'); assert.equal(requests.length, count);
    const recovered = await c.call('run', { ...input, prompt: 'after crash' }); assert.equal(recovered.outcome, 'completed');
    assert.equal(recovered.messages.filter(m => m.role === 'user' && m.text === 'after crash').length, 1);
  } finally { await c?.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
