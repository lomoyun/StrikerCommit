import { createInterface } from 'node:readline';

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
let sequence = 0;

function send(payload, correlationId) {
  sequence += 1;
  const envelope = {
    protocolVersion: '1',
    messageId: `mock-${sequence}`,
    correlationId,
    payload,
  };
  process.stdout.write(`${JSON.stringify(envelope)}\n`);
}

for await (const line of lines) {
  const envelope = JSON.parse(line);
  const payload = envelope.payload;
  if (payload.type === 'hello') {
    send({
      type: 'helloAck',
      workerName: 'StrikerCommit Test Worker',
      capabilities: payload.requestedCapabilities,
      supportsResume: true,
    }, envelope.messageId);
    continue;
  }
  if (payload.type === 'run') {
    send({
      type: 'event',
      runId: payload.runId,
      event: {
        kind: 'messageDelta',
        runId: payload.runId,
        conversationId: payload.conversationId,
        text: 'mock result',
      },
    }, envelope.messageId);
    continue;
  }
  if (payload.type === 'shutdown') {
    lines.close();
    break;
  }
}
