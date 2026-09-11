import { readFile, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';

export async function runLedger(home) {
  const filename = join(home, 'desktop-runs.json'); let records = {};
  try { const data = JSON.parse(await readFile(filename, 'utf8')); if (data.version !== 1 || !data.records || typeof data.records !== 'object') throw new Error('Invalid run ledger'); records = data.records; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  async function persist() { const temp = `${filename}.${randomUUID()}.tmp`; await writeFile(temp, JSON.stringify({ version: 1, records }), { flag: 'wx', mode: 0o600 }); await rename(temp, filename); }
  function hash(input) { return createHash('sha256').update(JSON.stringify([input.sessionId, input.prompt])).digest('hex'); }
  return {
    previous(id, input) { const record = records[id]; if (record && record.hash !== hash(input)) throw Object.assign(new Error('请求 ID 已用于另一条消息'), { code: 'DSH_DUPLICATE' }); return record; },
    async begin(id, input, seq) { records[id] = { sessionId: input.sessionId, hash: hash(input), seq, status: 'running' }; await persist(); },
    async finish(id, status) { records[id].status = status; await persist(); },
  };
}
