import {
  bindSession, checkpoint, context, createSession, createTask, entries, expandTask,
  hash, canonicalJson, LiteError, readConfig, readLocalUser, readSession, readTask,
  listTasks, readText, readTrace, recover, requiredText, updateTask, withLock,
  transact, planMigration, applyMigration, directoryMigration, nativeAdvice, filePath, safeName,
} from "@trellis-lite/core";
import { existsSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { planInstall } from "../../vendor/tll/cli/templates.ts";
import { PLATFORMS } from "../../vendor/tll/cli/platforms.ts";

const text = (value, label) => requiredText(value, label);
function ready(root) {
  const config = readConfig(root);
  if (!config) throw new LiteError("NOT_INITIALIZED", "Enable TLL in project settings first");
  if (config.product !== "tll") throw new LiteError("MIGRATION_REQUIRED", "Migrate legacy records before writing tasks");
}
function actor(root, input) {
  return text(input.actor || readLocalUser(root), "Local user");
}
function summary(task) {
  return { meta: task.meta, format: task.format, revision: task.revision, directory: task.directory };
}
function eventSummary(event) {
  const { snapshots: _snapshots, ...data } = event;
  return { ...data, snapshotPaths: Object.keys(_snapshots) };
}
function project(root) {
  const legacy = existsSync(filePath(root, ".trellis"));
  const config = legacy ? null : readConfig(root);
  return { initialized: config?.product === "tll", legacy, user: legacy ? null : readLocalUser(root) ?? null,
    platforms: PLATFORMS, gitExecution: false, project: readText(root, ".tll/project.md"),
    transactions: entries(root, ".tll/.local/transactions").filter(e => e.isFile() && e.name.endsWith(".json"))
      .map(e => { const tx = JSON.parse(readText(root, `.tll/.local/transactions/${e.name}`)); return { id: tx.id, status: tx.state }; }) };
}
function installPlan(root, input) {
  const config = readConfig(root);
  if (config && config.product !== "tll") throw new LiteError("MIGRATION_REQUIRED", "Migrate legacy records before updating");
  if (entries(root, ".trellis").length) throw new LiteError("MIGRATION_REQUIRED", "Existing .trellis must be migrated explicitly before enabling TLL");
  return planInstall(root, { user: actor(root, input), platforms: input.platforms ?? [], hooks: input.hooks === true });
}
function token(plan) { return hash(canonicalJson(plan)); }
function confirm(input) {
  if (input.confirmed !== true) throw new LiteError("CONFIRMATION_REQUIRED", "Review the changes and confirm this action");
}
function assertPlan(input, plan) {
  confirm(input);
  if (input.previewToken !== token(plan)) throw new LiteError("REVISION_CONFLICT", "Project changed since preview; preview again");
}
export const readOperations = new Set(["project", "list", "show", "trace", "context", "readContextFile", "installPreview", "migrationPreview", "renamePreview", "transaction", "native"]);

export function execute(root, operation, input = {}) {
  if (operation === "project") return project(root);
  if (operation === "list") {
    const data = listTasks(root, input.archive === true);
    return { tasks: data.tasks.map(summary), warnings: data.warnings };
  }
  if (operation === "show") return readTask(root, text(input.id, "Task ID"));
  if (operation === "context") return context(root, { id: input.id, specs: input.specs, budget: input.budget });
  if (operation === "readContextFile") return contextFile(root, input);
  if (operation === "trace") {
    const events = readTrace(root, text(input.id, "Task ID"));
    if (input.eventId) return events.find(e => e.id === input.eventId) ?? null;
    return events.map(eventSummary);
  }
  if (operation === "installPreview") {
    const plan = installPlan(root, input);
    return { ...plan, previewToken: token(plan) };
  }
  if (operation === "installApply") return applyInstall(root, input);
  if (operation === "migrationPreview") { const plan = planMigration(root); return { ...plan, previewToken: token(plan) }; }
  if (operation === "migrationApply") { const plan = planMigration(root); assertPlan(input, plan); return applyMigration(root, plan); }
  if (operation === "renamePreview") { const plan = namespacePreview(root); return { ...plan, previewToken: token(plan) }; }
  if (operation === "renameApply") { const plan = namespacePreview(root); assertPlan(input, plan); return directoryMigration(root, true); }
  if (operation === "transaction") return JSON.parse(readText(root, `.tll/.local/transactions/${safeName(text(input.id, "Transaction"))}.json`) ?? "null");
  if (operation === "recover") { confirm(input); return recover(root, text(input.transaction, "Transaction"), input.rollback === true); }
  if (operation === "native") return nativeAdvice(input);
  return taskOperation(root, operation, input);
}

function namespacePreview(root) {
  const plan = directoryMigration(root, false);
  const inventory = [];
  function visit(key) {
    for (const entry of entries(root, key).sort((a, b) => a.name.localeCompare(b.name))) {
      const path = `${key}/${entry.name}`; const resolved = filePath(root, path);
      if (entry.isDirectory()) { inventory.push({ path, directory: true }); visit(path); }
      else inventory.push({ path, sha256: createHash("sha256").update(readFileSync(resolved)).digest("hex") });
    }
  }
  visit(".trellis");
  return { ...plan, inventory };
}

function applyInstall(root, input) {
  const previewed = installPlan(root, input); assertPlan(input, previewed);
  if (previewed.conflicts.length) throw new LiteError("TEMPLATE_CONFLICT", previewed.conflicts.join("\n"));
  return withLock(root, "project", () => {
    const plan = installPlan(root, input);
    // Core's first lock creates the local-state ignore rule itself. Account only
    // for that deterministic write, while still comparing all other previewed bytes.
    const afterLock = { ...previewed, changes: previewed.changes.filter(change => !(change.path === ".tll/.gitignore" && change.before === null && change.after === "/.local/\n")) };
    if (token(plan) !== token(previewed) && token(plan) !== token(afterLock)) throw new LiteError("REVISION_CONFLICT", "Project changed while applying preview; preview again");
    return transact(root, plan.changes);
  });
}

function taskOperation(root, operation, input) {
  ready(root);
  if (operation === "create") return createTask(root, { title: input.title, actor: actor(root, input),
    id: input.id, format: input.format, prd: input.prd, plan: input.plan });
  const id = text(input.id, "Task ID");
  if (operation === "update") return updateTask(root, id, {
    expectedRevision: input.expectedRevision, prd: input.prd, plan: input.plan, metadata: input.metadata,
  });
  if (operation === "expand") return expandTask(root, id, input.expectedRevision);
  if (operation === "start") {
    const task = updateTask(root, id, { expectedRevision: input.expectedRevision, metadata: { status: "doing" } });
    // A window owns its own UUID. Never reuse another window's binding implicitly.
    const session = input.session ? readSession(root, input.session)
      : createSession(root, { human: actor(root, input), platform: "strikercommit" });
    return { task, session: bindSession(root, session.id, id) };
  }
  if (operation === "checkpoint") {
    const session = readSession(root, text(input.session, "Work session"));
    const event = checkpoint(root, id, { session, input: input.event,
      collected: { verification: "not-run-by-checkpoint", gitExecution: false } });
    return { event, task: readTask(root, id) };
  }
  throw new LiteError("UNSUPPORTED_OPERATION", "This operation is not available in the workbench");
}

function contextFile(root, input) {
  const sections = context(root, { id: text(input.id, "Task ID"), specs: input.specs }).sections;
  const section = sections.find(s => s.path === input.path && !s.path.includes("#"));
  if (!section) throw new LiteError("UNSAFE_PATH", "Select a file referenced by this task context");
  const content = readText(root, section.path);
  if (content === null || hash(content) !== input.revision) throw new LiteError("REVISION_CONFLICT", "Context file changed; refresh context");
  return { path: section.path, revision: input.revision, content };
}
