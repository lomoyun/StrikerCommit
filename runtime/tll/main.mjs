import { Buffer } from "node:buffer";
import { execute, readOperations } from "./operations.mjs";

const MAX_INPUT = 2 * 1024 * 1024;
const MAX_OUTPUT = 16 * 1024 * 1024;
async function main() {
 try {
  const parts = []; let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > MAX_INPUT) throw new Error("Request exceeds 2 MiB");
    parts.push(chunk);
  }
  const request = JSON.parse(Buffer.concat(parts).toString("utf8"));
  if (request.schemaVersion !== 1 || typeof request.root !== "string") throw new Error("Invalid bridge request");
  if (request.readOnly && !readOperations.has(request.operation)) throw Object.assign(new Error("Read-only request cannot write records"), { code: "READ_ONLY" });
  const result = JSON.stringify({ schemaVersion: 1, data: execute(request.root, request.operation, request.input) });
  if (Buffer.byteLength(result) > MAX_OUTPUT) throw new Error("Result exceeds 16 MiB; select a smaller scope");
  process.stdout.write(result);
} catch (error) {
  process.stdout.write(JSON.stringify({ schemaVersion: 1, error: { code: error.code ?? "TLL_FAILED", message: error.message ?? "TLL operation failed", recoverable: true } }));
  process.exitCode = 1;
 }
}
void main();
