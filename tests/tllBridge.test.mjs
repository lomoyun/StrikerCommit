import test from "node:test";
import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { resolve, join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import process from "node:process";

const base = resolve(".tmp/tll-tests"); mkdirSync(base, { recursive: true });
const runtime = resolve("src-tauri/resources/tll");
const node = join(runtime, process.platform === "win32" ? "node.exe" : "node");
await build({ entryPoints: ["vendor/tll/core/index.ts"], outfile: join(base, "core.mjs"), bundle: true, packages: "external", platform: "node", format: "esm" });
await build({ entryPoints: ["src/features/tasks/taskScopeModel.ts", "src/features/tasks/taskAgentContext.ts", "src/features/workspace/reviewContextModel.ts"], entryNames: "[name]", outdir: base, bundle: true, platform: "node", format: "esm", outExtension: { ".js": ".mjs" } });
const core = await import(pathToFileURL(join(base, "core.mjs")));
const { taskScopedData } = await import(pathToFileURL(join(base, "taskScopeModel.mjs")));
const { taskAgentMessage } = await import(pathToFileURL(join(base, "taskAgentContext.mjs")));
const navigation = await import(pathToFileURL(join(base, "reviewContextModel.mjs")));
function fixture(t) {
  const root = mkdtempSync(join(base, "project-"));
  t.after(() => { assert.ok(!relative(base, root).startsWith("..")); rmSync(root, { recursive: true, force: true, maxRetries: 5 }); });
  return root;
}
function request(root, operation, input = {}, readOnly = false) {
  const child = spawnSync(node, [join(runtime, "bridge.cjs")], { input: JSON.stringify({ schemaVersion: 1, root, operation, input, readOnly }), encoding: "utf8", windowsHide: true, timeout: 30000, maxBuffer: 17 * 1024 * 1024 });
  assert.ifError(child.error); const result = JSON.parse(child.stdout);
  assert.equal(result.schemaVersion, 1); return result;
}
function call(...args) { const result = request(...args); assert.equal(result.error, undefined, JSON.stringify(result.error)); return result.data; }
function initialize(root) {
  const options = { actor: "Alice", platforms: [], hooks: false };
  const preview = call(root, "installPreview", options, true);
  call(root, "installApply", { ...options, previewToken: preview.previewToken, confirmed: true });
}
function git(root, ...args) { return execFileSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true }).trim(); }

test("opening and previewing a clean or legacy project never writes; stale install preview is rejected", t => {
  const root = fixture(t); assert.equal(call(root, "project", {}, true).initialized, false); assert.deepEqual(readdirSync(root), []);
  const input = { actor: "Alice", platforms: ["codex"], hooks: false };
  const preview = call(root, "installPreview", input, true); assert.deepEqual(readdirSync(root), []);
  writeFileSync(join(root, "AGENTS.md"), "user changes");
  assert.equal(request(root, "installApply", { ...input, previewToken: preview.previewToken, confirmed: true }).error.code, "REVISION_CONFLICT");
  assert.equal(readFileSync(join(root, "AGENTS.md"), "utf8"), "user changes");
  mkdirSync(join(root, ".trellis")); assert.equal(call(root, "project", {}, true).legacy, true);
  assert.equal(request(root, "create", { title: "forbidden" }).error.code, "MIGRATION_REQUIRED");
});
test("Core and desktop alternate edits without losing metadata, attachments, stable steps or revision conflicts", t => {
  const root = fixture(t); initialize(root);
  for (const format of ["quick", "standard"]) {
    const task = core.createTask(root, { id: format, title: "跨设备任务", actor: "Alice", format, prd: "## 验收\n必须保持完整", plan: "- [ ] S42: 核对证据" });
    core.writeAtomic(root, `${task.directory}/research/evidence.txt`, "attachment");
    const updated = call(root, "update", { id: format, expectedRevision: task.revision, metadata: { extension: { issue: 42 } }, plan: "- [x] S42: 核对证据" });
    assert.equal(core.readTask(root, format).plan, updated.plan); assert.deepEqual(updated.meta.extension, { issue: 42 });
    const external = core.updateTask(root, format, { expectedRevision: updated.revision, prd: "external editor" });
    assert.equal(request(root, "update", { id: format, expectedRevision: updated.revision, prd: "stale" }).error.code, "REVISION_CONFLICT");
    assert.equal(core.readTask(root, format).prd, "external editor");
    const expanded = call(root, "expand", { id: format, expectedRevision: external.revision });
    assert.equal(expanded.format, "standard"); assert.equal(core.readText(root, `${task.directory}/research/evidence.txt`), "attachment");
    assert.equal("prd" in call(root, "list", {}, true).tasks[0], false);
  }
});
test("work sessions are independent; checkpoint retry is idempotent; active policy never stages or commits", t => {
  const root = fixture(t); git(root, "init", "-q"); git(root, "config", "user.name", "Alice"); git(root, "config", "user.email", "alice@example.test");
  initialize(root); const created = call(root, "create", { id: "delivery", title: "Delivery" });
  git(root, "add", "--", "AGENTS.md", ".tll"); git(root, "commit", "-qm", "fixture");
  const policy = { schemaVersion: 1, product: "tll", identity: "Alice <alice@example.test>", scope: "task", duration: "repo-user", grantedAt: "2026-09-10" };
  core.writeAtomic(root, `.tll/.local/policies/${core.hash(policy.identity)}.json`, JSON.stringify(policy));
  writeFileSync(join(root, "user.txt"), "staged user work"); git(root, "add", "--", "user.txt");
  const head = git(root, "rev-parse", "HEAD"), index = git(root, "diff", "--cached", "--binary");
  const started = call(root, "start", { id: "delivery", expectedRevision: created.revision });
  const second = call(root, "start", { id: "delivery", expectedRevision: started.task.revision });
  assert.notEqual(started.session.id, second.session.id);
  const input = { id: "delivery", session: second.session.id, event: { schemaVersion: 1, key: "retry-key", type: "verify", summary: "User reports tests passed", expectedRevision: second.task.revision, evidence: { source: "reported", command: "npm test", result: "passed" } } };
  const first = call(root, "checkpoint", input), retry = call(root, "checkpoint", input); assert.equal(first.event.id, retry.event.id);
  const trace = call(root, "trace", { id: "delivery" }, true); assert.equal(trace.length, 1); assert.equal(trace[0].snapshots, undefined);
  assert.ok(call(root, "trace", { id: "delivery", eventId: trace[0].id }, true).snapshots);
  const done = call(root, "checkpoint", { ...input, event: { ...input.event, key: "done", type: "done", summary: "Goal accepted", expectedRevision: first.task.revision } });
  assert.equal(done.task.meta.status, "done"); assert.equal(done.event.collected.gitExecution, false);
  assert.equal(git(root, "rev-parse", "HEAD"), head); assert.equal(git(root, "diff", "--cached", "--binary"), index);
  assert.equal(request(root, "create", { title: "read only" }, true).error.code, "READ_ONLY");
  assert.ok(request(root, "autoCommit", {}).error);
});
test("Unicode context respects byte budget with complete sections and version-checked reads", t => {
  const root = fixture(t); initialize(root); const prd = "验收条件绝不能截断\n".repeat(3000);
  call(root, "create", { id: "large", title: "Large", format: "standard", prd });
  const context = call(root, "context", { id: "large", budget: 16384 }, true);
  assert.ok(Buffer.byteLength(JSON.stringify(context)) <= 16384);
  const section = context.sections.find(s => s.path.endsWith("prd.md")); assert.equal(section.content, undefined); assert.ok(section.omitted);
  assert.equal(call(root, "readContextFile", { id: "large", path: section.path, revision: section.revision }, true).content, prd);
  core.writeAtomic(root, section.path, "external");
  assert.equal(request(root, "readContextFile", { id: "large", path: section.path, revision: section.revision }, true).error.code, "REVISION_CONFLICT");
  assert.equal(request(root, "readContextFile", { id: "large", path: "../outside", revision: "x" }, true).error.code, "UNSAFE_PATH");
  assert.throws(() => taskAgentMessage("多".repeat(20000), { context, evidence: [] }), /32768/);
});
test("pending transaction recovery is explicit and refuses later edits", t => {
  const root = fixture(t); initialize(root);
  const tx = { schemaVersion: 1, id: "interrupted", state: "pending", changes: [{ path: ".tll/project.md", before: core.readText(root, ".tll/project.md"), after: "updated project" }] };
  core.writeAtomic(root, ".tll/.local/transactions/interrupted.json", JSON.stringify(tx));
  assert.equal(call(root, "transaction", { id: tx.id }, true).changes[0].path, ".tll/project.md");
  assert.equal(request(root, "recover", { transaction: tx.id }).error.code, "CONFIRMATION_REQUIRED");
  assert.equal(call(root, "recover", { transaction: tx.id, rollback: false, confirmed: true }).state, "applied");
  core.writeAtomic(root, ".tll/project.md", "later edit");
  assert.equal(request(root, "recover", { transaction: tx.id, rollback: true, confirmed: true }).error.code, "CONFLICT");
  assert.equal(core.readText(root, ".tll/project.md"), "later edit");
});
test("directory migration previews all file hashes and refuses changed inventory", t => {
  const root = fixture(t); mkdirSync(join(root, ".trellis")); writeFileSync(join(root, ".trellis", "attachment.bin"), Buffer.from([0, 255, 42]));
  const preview = call(root, "renamePreview", {}, true); assert.equal(preview.inventory.length, 1);
  writeFileSync(join(root, ".trellis", "attachment.bin"), Buffer.from([0, 254, 42]));
  assert.equal(request(root, "renameApply", { previewToken: preview.previewToken, confirmed: true }).error.code, "REVISION_CONFLICT");
  const refreshed = call(root, "renamePreview", {}, true);
  assert.equal(call(root, "renameApply", { previewToken: refreshed.previewToken, confirmed: true }).applied, true);
  assert.deepEqual(readFileSync(join(root, ".tll", "attachment.bin")), Buffer.from([0, 254, 42]));
});
test("large task folders keep list and trace responses projected", t => {
  const root = fixture(t); initialize(root);
  for (let i = 0; i < 30; i++) core.createTask(root, { id: `task-${i}`, actor: "Alice", title: `Task ${i}`, format: "standard", prd: "完整验收\n".repeat(3000) });
  const task = core.readTask(root, "task-0"); const session = core.bindSession(root, core.createSession(root, { human: "Alice", platform: "test" }).id, task.meta.id);
  for (let i = 0; i < 25; i++) core.checkpoint(root, task.meta.id, { session, input: { schemaVersion: 1, key: `checkpoint-${i}`, type: "checkpoint", summary: `Reported outcome ${i}`, expectedRevision: task.revision } });
  const start = Date.now(); const listed = call(root, "list", {}, true); const trace = call(root, "trace", { id: task.meta.id }, true);
  assert.equal(listed.tasks.length, 30); assert.equal(trace.length, 25); assert.ok(Buffer.byteLength(JSON.stringify(listed)) < 32768); assert.ok(trace.every(event => !event.snapshots));
  t.diagnostic(`30 large tasks / 25 snapshots: list + trace ${Date.now() - start} ms, ${Buffer.byteLength(JSON.stringify(listed))} list bytes. Core still reads complete source files internally.`);
});
test("task scope intersects turn/file links and never includes unrelated sessions or files", () => {
  const files = ["a.ts", "b.ts", "c.ts"].map(path => ({ path }));
  const data = { selectedActivityId: "review-1", activities: [{ id: "review-1" }, { id: "review-2" }], repositoryStatus: { changes: files }, selectedDiff: { path: "c.ts" }, fileGroups: [{ files }], reviewSession: { id: "review-1", reviewFiles: files, turns: [{ id: "turn-1", changedFiles: files.slice(0, 2) }, { id: "turn-2", changedFiles: files.slice(1) }], cleanupSuggestions: files, commitPlan: { recommendedFiles: files.map(f => f.path), excludedFiles: [] } } };
  const scoped = taskScopedData(data, [{ kind: "reviewSession", targetId: "review-1", turnId: "turn-1", filePath: "b.ts" }]);
  assert.deepEqual(scoped.reviewSession.reviewFiles.map(f => f.path), ["b.ts"]); assert.deepEqual(scoped.reviewSession.turns.map(t => t.id), ["turn-1"]); assert.equal(scoped.selectedDiff, null);
  assert.equal(taskScopedData(data, []).reviewSession.reviewFiles.length, 0); assert.equal(data.reviewSession.reviewFiles.length, 3);
  const invalid = taskScopedData(data, [{ kind: "reviewSession", targetId: "review-1", turnId: "turn-1", filePath: "c.ts" }]); assert.equal(invalid.reviewSession.reviewFiles.length, 0);
});
test("new Task deep links and legacy evidence coordinates round trip", () => {
  const context = { view: "tasks", taskId: "中文-goal", sessionId: "s", turnId: "t", filePath: "src/a.ts", conversationId: "c" };
  assert.deepEqual(navigation.decodeReviewContextSearch(navigation.encodeReviewContextSearch(context)), context);
  assert.deepEqual(navigation.parseStoredReviewContext(navigation.serializeReviewContext(context)), context);
  assert.equal(navigation.reviewContextsEqual(context, { ...context, taskId: "another" }), false);
  assert.equal(navigation.sanitizeReviewContext({ view: "session", sessionId: "old" }).sessionId, "old");
});
