import { resolve, join } from 'node:path';
import { mkdir, open, readFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { startContext } from './bootstrap.mjs';
import { createServices } from './services.mjs';
import { conversations } from './conversations.mjs';

const write = process.stdout.write.bind(process.stdout);
for (const method of ['log', 'warn', 'error', 'info', 'debug']) console[method] = () => {};
const home = resolve(process.argv[2]);
await mkdir(home, { recursive: true });
const lockPath = join(home, 'desktop-owner.json');
const nonce = randomUUID();
function send(value) { const line = JSON.stringify({ version: 1, ...value }); if (Buffer.byteLength(line) > 4 * 1024 * 1024) throw new Error('Output limit'); write(line + '\n'); }
async function lock() {
  try { const f = await open(lockPath, 'wx'); await f.writeFile(JSON.stringify({ pid: process.pid, nonce })); await f.close(); }
  catch (cause) {
    if (cause.code !== 'EEXIST') throw cause;
    const owner = JSON.parse(await readFile(lockPath, 'utf8'));
    try { process.kill(owner.pid, 0); throw new Error('DSH home already in use'); }
    catch (e) { if (e.code !== 'ESRCH') throw e; }
    await unlink(lockPath); return lock();
  }
}
let ctx, chat;
const pendingTools = new Map();
function callTool(requestId, name, args, signal) {
  return new Promise((resolve, reject) => {
    const toolId = randomUUID();
    const abort = () => { pendingTools.delete(toolId); reject(new Error('Tool canceled')); };
    if (signal.aborted) { reject(new Error('Tool canceled')); return; }
    signal.addEventListener('abort', abort, { once: true });
    pendingTools.set(toolId, value => { signal.removeEventListener('abort', abort); resolve(value); });
    send({ id: requestId, event: { kind: 'tool', toolId, name, arguments: args } });
  });
}
async function shutdown() {
  await chat?.close(); await ctx?.fiber.dispose();
  const owner = JSON.parse(await readFile(lockPath, 'utf8').catch(() => '{}'));
  if (owner.nonce === nonce) await unlink(lockPath);
}
try {
  await lock();
  ctx = await startContext(home);
  const services = await createServices(ctx, home);
  chat = await conversations(ctx, services.workspace, (id, event) => send({ id, event }), callTool);
  send({ ready: true });
  let queue = Promise.resolve(); let buffer = Buffer.alloc(0);
  async function request(message) {
    const { id, operation, input = {} } = message;
    try {
      if (message.version !== 1 || typeof id !== 'string') throw new Error('Invalid protocol');
      if (operation === 'toolResult') { pendingTools.get(input.toolId)?.(input.result); pendingTools.delete(input.toolId); return; }
      if (operation === 'shutdown') { await shutdown(); process.exit(0); }
      const operations = { ...services.operations, conversationCreate: chat.create, conversationOpen: chat.open,
        conversationChange: chat.change, run: chat.run, cancel: chat.cancel };
      if (!Object.hasOwn(operations, operation)) throw new Error('Unknown operation');
      send({ id, data: await operations[operation](input, id) ?? {} });
    } catch (cause) { send({ id, error: { code: cause.code || 'DSH_FAILED', message:
      cause.code?.startsWith('DSH_') || cause.constructor.name === 'InputError' ? cause.message :
        cause.code === 'SETTINGS_CONFLICT' || cause.code === 'WORKSPACE_CONFLICT' ? '配置已更新，请保留草稿并刷新后重试' : 'DSH 操作失败，请检查模型配置或恢复历史后重试' } }); }
  }
  process.stdin.on('data', chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    if (buffer.length > 1024 * 1024) { process.exitCode = 1; process.stdin.destroy(); return; }
    let index;
    while ((index = buffer.indexOf(10)) >= 0) {
      const line = buffer.subarray(0, index); buffer = buffer.subarray(index + 1);
      let message; try { message = JSON.parse(line); } catch { process.stdin.destroy(); return; }
      if (['run', 'cancel', 'toolResult'].includes(message.operation)) void request(message);
      else queue = queue.then(() => request(message));
    }
  });
  process.stdin.on('end', () => { void shutdown().finally(() => process.exit()); });
} catch { send({ error: { code: 'DSH_BOOT', message: 'DSH 运行时无法启动，请检查运行资源与应用数据目录' } }); await shutdown(); process.exitCode = 1; }
