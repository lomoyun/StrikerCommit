import { createServer } from 'node:http';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';

export async function mockDshProvider() {
  const requests = [];
  const server = createServer(async (request, response) => {
    let text = ''; for await (const part of request) text += part;
    if (request.method === 'GET') { response.setHeader('Content-Type', 'application/json'); response.end(JSON.stringify({ data: [{ id: 'desktop-fixture' }] })); return; }
    const body = JSON.parse(text); requests.push(body);
    response.writeHead(200, { 'Content-Type': 'text/event-stream' });
    const chunk = (delta, reason = null) => ({ id: 'fixture', object: 'chat.completion.chunk', model: 'desktop-fixture', created: 1, choices: [{ index: 0, delta, finish_reason: reason }] });
    const send = value => response.write(`data: ${JSON.stringify(value)}\n\n`);
    if (body.messages.findLast(m=>m.role==='user')?.content === 'native cancellation') { send(chunk({ role: 'assistant', content: '取消中的片段' })); return; }
    if (body.messages.findLast(m=>m.role==='user')?.content === 'visual long response') {
      send(chunk({ role: 'assistant', content: '# 阅读与滚动验收\n\n' + Array.from({ length: 35 }, (_, i) => `第 ${i + 1} 段：保留任务目标、原始证据和验证结果。`).join('\n\n') }));
      await delay(1800); send(chunk({ content: '\n\n流式新增：用户向上阅读时保持当前位置。' }));
      await delay(1200); send(chunk({}, 'stop')); response.end('data: [DONE]\n\n'); return;
    }
    if (body.tools?.some(t=>t.function.name==='get_repository_status') && body.messages.at(-1).role !== 'tool') {
      send(chunk({ role: 'assistant', tool_calls: [{ index: 0, id: 'native_tool', type: 'function', function: { name: 'get_repository_status', arguments: '{}' } }] }));
      send(chunk({}, 'tool_calls')); response.end('data: [DONE]\n\n'); return;
    }
    send(chunk({ role: 'assistant', content: 'DSH 原生回复：' })); await delay(300);
    send(chunk({ content: '已读取任务上下文与仓库状态。' })); send(chunk({}, 'stop'));
    send({ ...chunk({}, 'stop'), choices: [], usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120, prompt_tokens_details: { cached_tokens: 40 } } });
    response.end('data: [DONE]\n\n');
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  return { requests, url: `http://127.0.0.1:${server.address().port}/v1`, async close() { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); } };
}
