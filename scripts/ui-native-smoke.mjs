import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { spawn, execFileSync } from "node:child_process";
import { resolve, join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const dshMode = true;
const smokeName = dshMode ? 'dsh' : 'tll'; const port = dshMode ? '9238' : '9237';
process.env.ADW_SMOKE_LIBRARY = "1";
process.env.ADW_SMOKE_CDP_PORT = port;
const { CdpClient, evaluate, waitForCdp } = await import("./session-ui-smoke.mjs");
const base = resolve(".tmp/ui-redesign/native"); await mkdir(base, { recursive: true });
const repository = await mkdtemp(join(base, "project-"));
function git(...args) { return execFileSync("git", args, { cwd: repository, encoding: "utf8", windowsHide: true }).trim(); }
git("init", "-q"); git("config", "user.name", "Smoke"); git("config", "user.email", "smoke@example.test"); git("config", "core.autocrlf", "false");
await writeFile(join(repository, "a.ts"), "export const a = 1;\n"); await writeFile(join(repository, "b.ts"), "export const b = 1;\n");
git("add", "--", "a.ts", "b.ts"); git("commit", "-qm", "test baseline");
const head = git("rev-parse", "HEAD"), index = git("diff", "--cached", "--binary");
const exe = resolve(process.env.TLL_SMOKE_EXE ?? "src-tauri/target/debug/striker-commit.exe");
assert.ok((await readFile(exe)).includes(Buffer.from(`com.strikercommit.${smokeName}-integration-smoke`)), "Build the isolated smoke application identifier before running this test");
// Build with .tmp/tll-smoke.config.json: isolated application identifier and hidden window.
// Never use a normal user instance for this test.
const mockEnvironment = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("ADW_LLM_")));
const provider = dshMode ? await (await import('./dsh-smoke-provider.mjs')).mockDshProvider() : null;
const app = spawn(exe, [], { cwd: base, windowsHide: true, stdio: ["ignore", "pipe", "pipe"], env: { ...mockEnvironment, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}`, WEBVIEW2_USER_DATA_FOLDER: repository + "-webview" } });
app.stdout.on("data", data => console.log(data.toString())); app.stderr.on("data", data => console.error(data.toString()));
let cdp;
const evidence = {};
const diagnostics = [];
try {
  cdp = new CdpClient(await waitForCdp()); await cdp.open(); await cdp.send("Runtime.enable"); await cdp.send("Page.enable");
  cdp.socket.addEventListener("message", event => { const item = JSON.parse(event.data); if (["Runtime.exceptionThrown", "Runtime.consoleAPICalled", "Log.entryAdded", "Network.loadingFailed", "Network.loadingFinished", "Network.responseReceived"].includes(item.method)) diagnostics.push(item); });
  await cdp.send("Log.enable"); await cdp.send("Network.enable");
  async function js(code) { return evaluate(cdp, code); }
  async function until(code, label) { for (let i = 0; i < 400; i++) { try { if (await js(`(async () => Boolean(await (${code})))()`)) return; } catch { /* document may be navigating */ } await delay(100); } throw new Error(`Timed out: ${label}\n${await js("document.body.innerText")}`); }
  async function click(label) {
    const match = `Array.from(document.querySelectorAll('button')).find(b => b.offsetParent !== null && (b.textContent.trim() === ${JSON.stringify(label)} || b.getAttribute('aria-label') === ${JSON.stringify(label)}) && !b.disabled)`;
    if (["模型设置", "提示词设置", "归档对话", "恢复对话"].includes(label) && !await js(`Boolean(${match})`)) await click("对话操作");
    await until(`Boolean(${match})`, label); await js(`(() => { const button=${match};button.focus();button.click(); })()`); await delay(180);
  }
  async function fill(selector, value) { await js(`(() => {const el=document.querySelector(${JSON.stringify(selector)}); if(!el) throw Error('Missing field'); const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto,'value').set.call(el,${JSON.stringify(value)});el.dispatchEvent(new Event('input',{bubbles:true}));})()`); await delay(100); }
  async function invoke(command, args = {}) { return js(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(command)},${JSON.stringify(args)})`); }
  async function tll(operation, input = {}) { return invoke("tll_request", { request: { repositoryPath: repository, operation, input } }); }
  await until("Boolean(window.__TAURI_INTERNALS__)", "real Tauri IPC");
  evidence.health = await invoke("app_health");
  await js(`localStorage.clear();localStorage.setItem('adw.repositoryPath',${JSON.stringify(repository)});localStorage.setItem('adw.language','zh');history.replaceState(null,'','?view=tasks');location.reload()`);
  await until("document.body.innerText.includes('此项目尚未启用 TLL')", "clean project Task entry");
  assert.equal(await js("document.querySelector('[data-theme]')?.getAttribute('data-theme')"), "light", "first use defaults to light");
  await click("项目设置"); await fill("section input:not([type=checkbox])", "Smoke User");
  await click("预览初始化 / 更新");
  await until("document.body.innerText.includes('确认应用预览中的变更')", "preview");
  await js("Array.from(document.querySelectorAll('label')).find(e=>e.textContent.includes('我已核对')).querySelector('input').click()");
  await click("确认应用预览中的变更");
  await until("!Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='新建任务')?.disabled", "initialization applied");
  await click("新建任务"); await fill("form input", "原生桌面集成验收");
  // Fill the stable ID using its label, independently of layout changes.
  await js("(() => {const el=Array.from(document.querySelectorAll('form label')).find(e=>e.textContent.includes('稳定任务')).querySelector('input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,'native-task');el.dispatchEvent(new Event('input',{bubbles:true}));})()");
  await click("创建"); await until("document.querySelector('input[aria-label=任务标题]')", "task editor");
  await fill("section textarea", "## 验收\n- 保留原文、证据和提交边界。\n");
  await click("Plan"); await fill("section textarea", "- [ ] S42: 验证原生链路");
  await click("保存"); await until("document.body.innerText.includes('已保存')", "save settled");
  evidence.task = await tll("show", { id: "native-task" }); assert.ok(evidence.task.plan.includes("S42"));
  await click("开始 / 继续任务"); await click("活动与交接"); await fill("section textarea", "原生桌面检查点；验证由 smoke 执行"); await click("记录事件");
  await until("document.body.innerText.includes('原生桌面检查点')", "event visible");
  evidence.trace = await tll("trace", { id: "native-task" }); assert.equal(evidence.trace.length, 1);
  await click("上下文"); await click("生成上下文"); await until("document.body.innerText.includes('.tll/tasks/native-task/task.md')", "context preview");
  await writeFile(join(repository, "a.ts"), "export const a = 2;\n"); await writeFile(join(repository, "b.ts"), "export const b = 3;\n");
  const review = await invoke("start_manual_review_session", { input: { repositoryPath: repository, title: "Task evidence review" } });
  evidence.reviewId = review.detail.id;
  await js(`localStorage.setItem('adw.selectedReviewSessionId',${JSON.stringify(review.detail.id)});history.replaceState(null,'',${JSON.stringify(`?view=tasks&taskId=native-task&sessionId=${review.detail.id}&filePath=a.ts`)});location.reload()`);
  await until("document.querySelector('[data-testid=markdown-reader]')", "task restored after reload");
  await click("关联证据"); await until("document.body.innerText.includes('Task evidence review')", "review available");
  await js("Array.from(document.querySelectorAll('label')).find(e=>e.textContent.includes('File ·')).querySelector('input').click()");
  await fill("section input:not([type=checkbox])", "明确关联 a.ts；b.ts 留在仓库范围"); await click("关联到当前任务");
  await until("document.body.innerText.includes('人工指定')", "association saved");
  evidence.links = await invoke("list_tll_links", { repositoryPath: repository, taskId: "native-task" }); assert.equal(evidence.links[0].filePath, "a.ts");
  await click("提交准备"); await until("document.body.innerText.includes('a.ts')", "task commit preparation");
  evidence.commitText = await js("document.body.innerText"); assert.ok(!evidence.commitText.includes("b.ts"));
  await js("navigator.clipboard.writeText=async text=>{window.__copiedCommitCommands=text;}");
  await click("全部命令");
  evidence.commands = await js("window.__copiedCommitCommands"); assert.ok(evidence.commands.includes("a.ts")); assert.ok(!evidence.commands.includes("b.ts"));
  await screenshot("commit-prep.png");
  await js("Array.from(document.querySelectorAll('article button')).find(b=>b.textContent.includes('a.ts')).click()");
  await until("Array.from(document.querySelectorAll('[role=tab]')).some(b=>b.textContent==='Diff'&&b.getAttribute('aria-selected')==='true')", "proposal file opens Diff");
  await click("提交计划");
  await fill("article textarea", "chore: preserve the reviewed commit description");
  await click("审查"); await click("提交准备");
  await until("document.querySelector('article textarea')?.value === 'chore: preserve the reviewed commit description'", "commit draft survives navigation");
  await click("对话"); await until("document.body.innerText.includes('Project Agent')", "native Agent workspace");
  if (dshMode) {
    await click('模型设置');
    await until("document.querySelector('[role=dialog] form')", 'native model form');
    const connectionName = '桌面验收 ' + repository.split(/[\\/]/).at(-1);
    await fill('[role=dialog] form input', connectionName);
    const values = [provider.url, 'fixture-only-key', 'desktop-fixture', '65536', '1024'];
    for (let i=0;i<values.length;i++) await js(`(() => {const el=document.querySelectorAll('[role=dialog] form input')[${i+1}];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,${JSON.stringify(values[i])});el.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    await click('保存连接与模型'); await until("document.body.innerText.includes('连接与模型已保存')", 'model saved');
    await js(`Array.from(document.querySelectorAll('[role=dialog] button')).find(b=>b.textContent.trim()===${JSON.stringify(connectionName)}).parentElement.querySelectorAll('button')[2].click()`);
    await until("window.__TAURI_INTERNALS__.invoke('dsh_request',{operation:'modelState',input:{}}).then(s=>s.selected.model==='desktop-fixture')", 'fixture model selected');
    await screenshot('models.png'); await click('关闭');
    await click('提示词设置');
    await until("document.querySelector('[role=dialog] select')", 'prompt form');
    await js("(() => {const el=document.querySelector('[role=dialog] select');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(el,'persona');el.dispatchEvent(new Event('change',{bubbles:true}));})()");
    await fill('[role=dialog] textarea', '原生桌面验收角色'); await click('预览'); await click('保存提示词'); await until("document.body.innerText.includes('已保存，影响新建对话')", 'prompt saved');
    await screenshot('prompts.png'); await click('关闭');
    const previousConversation = await js("document.querySelector('button[data-conversation-id][aria-current=true]')?.dataset.conversationId");
    await click('新建对话');
    await until(`document.querySelector('button[data-conversation-id][aria-current=true]')?.dataset.conversationId !== ${JSON.stringify(previousConversation)} && document.querySelector('textarea') && !document.querySelector('textarea').disabled`, 'configured DSH conversation');
  } else { await click('Project Agent'); }
  await click("任务上下文"); await click("预览并关联当前对话"); await until("document.body.innerText.includes('后续消息附带此版本')", "explicit Agent context");
  await screenshot("agent-context.png"); await click("关闭");
  evidence.links = await invoke("list_tll_links", { repositoryPath: repository, taskId: "native-task" }); assert.ok(evidence.links.some(l => l.kind === "conversation"));
  const conversationId = evidence.links.find(l => l.kind === "conversation").targetId;
  await fill("textarea", "请概述此任务的验收目标。");
  await js("document.querySelector('textarea').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
  await until(`window.__TAURI_INTERNALS__.invoke('get_agent_conversation',{conversationId:${JSON.stringify(conversationId)}}).then(d=>d.messages.some(m=>m.role==='user'&&m.content.includes('taskContext')))`, "task context sent through actual Run");
  evidence.conversation = await invoke("get_agent_conversation", { conversationId });
  await until(`window.__TAURI_INTERNALS__.invoke('list_agent_runs',{conversationId:${JSON.stringify(conversationId)}}).then(r=>r.every(run=>!['pending','running','waiting'].includes(run.status)))`, "Agent run settled");
  const beforeRuns = await invoke("list_agent_runs", { conversationId });
  if (dshMode) {
    assert.equal(beforeRuns[0].status, 'completed');
    evidence.dsh = await invoke('open_dsh_conversation', { repositoryPath: repository, conversationId });
    assert.equal(evidence.dsh.native.sessionUsage.totalTokens, 120);
    assert.ok(provider.requests.some(r => r.messages.some(m => m.role === 'tool' && m.content.includes('branch'))));
    assert.ok(provider.requests[0].messages.some(m => m.role === 'system' && m.content.includes('原生桌面验收角色')));
    await until("document.querySelector('[data-testid=markdown-reader]')?.textContent.includes('DSH 原生回复')", "assistant rendered");
    await screenshot('dsh-conversation.png');
    await click("归档对话"); await until("document.querySelector('textarea')?.disabled", "archive is read only");
    await click("恢复对话"); await until("document.querySelector('textarea') && !document.querySelector('textarea').disabled", "restore conversation");
    assert.ok(!JSON.stringify(await invoke('dsh_request', { operation: 'modelState', input: {} })).includes('fixture-only-key'));
    const outside = await mkdtemp(join(base, 'outside-'));
    await assert.rejects(invoke('open_dsh_conversation', { repositoryPath: outside, conversationId }));
  }
  const beforeEdit = await tll("show", { id: "native-task" });
  await tll("update", { id: "native-task", expectedRevision: beforeEdit.revision, plan: "- [x] S42: 外部编辑器已更新" });
  await fill("textarea", "上下文过期时保留这条草稿");
  await js("document.querySelector('textarea').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
  await until("document.body.innerText.includes('任务上下文已变化')", "stale Agent context rejected");
  assert.equal(await js("document.querySelector('textarea').value"), "上下文过期时保留这条草稿");
  assert.equal((await invoke("list_agent_runs", { conversationId })).length, beforeRuns.length);
  await click("目标与计划"); await until("document.querySelector('[data-testid=markdown-reader]')", "return to task");
  await click("刷新"); await until("document.body.innerText.includes('磁盘版本已变化')", "external change preserves draft");
  await js("window.confirm=()=>true"); await click("读取最新版本"); await screenshot("task.png");
  await click("开始 / 继续任务"); await click("活动与交接");
  await js("(() => {const el=document.querySelector('select[aria-label=\"Event type\"]');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(el,'done');el.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await fill("section textarea", "本轮目标已验收；Git 仍由用户执行"); await click("记录事件");
  await until(`window.__TAURI_INTERNALS__.invoke('tll_request',{request:{repositoryPath:${JSON.stringify(repository)},operation:'show',input:{id:'native-task'},readOnly:true}}).then(t=>t.meta.status==='done')`, "goal completion recorded");
  evidence.done = await tll("show", { id: "native-task" });

  // Drafts remain in this window when changing views; no save is issued.
  await click("目标与计划"); await click("文档"); await click("编辑"); await click("PRD");
  await fill("section textarea", "## 未保存文档\n\n视觉验收草稿");
  await click("审查"); await click("目标与计划"); await click("编辑");
  assert.ok(await js("document.querySelector('section textarea').value.includes('视觉验收草稿')"));
  await click("阅读");
  await click("对话"); await until("document.querySelector('textarea')", "chat restored");
  await fill("textarea", "跨页面保留的对话草稿");
  await click("审查"); await click("对话");
  await until("document.querySelector('textarea')?.value === '跨页面保留的对话草稿'", "chat draft restored");
  const runCount = (await invoke("list_agent_runs", { conversationId })).length;
  await js("document.querySelector('textarea').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true}))");
  await delay(150); assert.equal((await invoke("list_agent_runs", { conversationId })).length, runCount);
  assert.equal(await js("document.querySelector('textarea').value"), "跨页面保留的对话草稿");
  await click("任务上下文"); await click("停止附带上下文"); await click("关闭");
  await fill("textarea", "native cancellation"); await click("发送");
  await until("document.body.innerText.includes('取消中的片段')", "native streaming fragment");
  await click("停止");
  await until("document.querySelector('footer [role=status]')?.textContent === '已停止'", "stop UI terminal state");
  await fill("textarea", "visual long response"); await click("发送");
  await until("document.querySelector('[data-testid=conversation-scroll]')?.scrollHeight > 1500", "long streamed Markdown");
  await js("(() => {const el=document.querySelector('[data-testid=conversation-scroll]');el.scrollTop=0;el.dispatchEvent(new Event('scroll',{bubbles:true}));})()");
  await until("document.body.innerText.includes('流式新增：')", "additional stream while reading history");
  assert.ok(await js("document.querySelector('[data-testid=conversation-scroll]').scrollTop < 32"), "stream must not pull reader to bottom");
  await until("document.querySelector('footer [role=status]')?.textContent === '已完成'", "continue after stop");
  await click("回到最新");
  assert.ok(await js("(() => {const el=document.querySelector('[data-testid=conversation-scroll]');return el.scrollHeight-el.clientHeight-el.scrollTop<80;})()"));
  await screenshot("chat-scroll-restored.png");
  const conversationAfterRecovery = await invoke("open_dsh_conversation", {repositoryPath:repository,conversationId});
  const latestReply = conversationAfterRecovery.native.messages.findLast(m=>m.role==='assistant').text;
  await js("Array.from(document.querySelectorAll('article button')).filter(b=>b.textContent.includes('复制原文')).at(-1).click()");
  assert.equal(await js("window.__copiedCommitCommands"), latestReply, "message copy preserves Markdown source");
  evidence.interactions = { drafts:true, composition:true, stop:true, continue:true, scrollPreserved:true, originalCopy:true };
  const bindingId = evidence.conversation.conversation.bindingId;
  const countBeforeNavigation = (await invoke("list_agent_conversations",{repositoryPath:repository,bindingId})).length;
  async function settle(view) {
    if (view === "overview") await until("document.body.innerText.includes('开发生命周期进度') && Boolean(document.querySelector('section[aria-label=\"当前待处理\"]'))", "overview loaded");
    else {
      await until(`Boolean(document.querySelector('[data-view="${view}"][aria-current="page"]'))`, view + " selected");
      await until("document.querySelector('[data-testid=task-scope-bar] option:checked')?.textContent.includes('原生桌面集成验收') && !document.body.innerText.includes('读取任务范围')", "Task scope loaded");
      if (view === "tasks") await until("Boolean(document.querySelector('[data-testid=markdown-reader]'))", "document loaded");
      if (view === "changes") await until("document.body.innerText.includes('a.ts')", "commit files loaded");
      if (view === "agent") await until("Boolean(document.querySelector('textarea')) && document.querySelector('[data-testid=conversation-scroll]')?.textContent.includes('流式新增：')", "conversation restored with terminal history");
    }
    await delay(200);
  }
  for (const theme of ["light", "dark"]) {
    await click("设置");
    await js(`(() => {const el=document.querySelector('#workspace-theme');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(el,${JSON.stringify(theme)});el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
    await screenshot("settings-" + theme + ".png"); await click("关闭");
    for (const [view, label] of [["tasks","目标与计划"],["agent","对话"],["session","审查"],["changes","提交准备"],["overview","概览"]]) {
      if (view !== "overview" && await js("!document.querySelector('[data-view]')")) await click("工作台");
      await click(label); await settle(view); await screenshot(view + "-" + theme + ".png");
      assert.ok(await js("document.documentElement.scrollWidth <= window.innerWidth + 1"), "No page overflow " + view);
    }
  }
  await click("工作台"); await click("对话");
  evidence.viewports = [];
  for (const [width,height,scale] of [[1280,800,1],[1440,900,1],[1920,1080,1],[1152,720,1.25],[960,600,1.5],[640,720,1]]) {
    await cdp.send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:scale,mobile:false});
    await delay(250);
    for (const [view,label] of [["agent","对话"],["tasks","目标与计划"],["session","审查"],["changes","提交准备"],["overview","概览"]]) {
      if (view !== "overview" && await js("!document.querySelector('[data-view]')")) await click("工作台");
      await click(label); await settle(view);
      const metrics = await js("({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,buttons:[...document.querySelectorAll('button')].filter(b=>b.offsetParent!==null).length})");
      assert.ok(metrics.scrollWidth <= width + 1, "viewport overflow " + view + width);
      evidence.viewports.push({view,width,height,scale,...metrics}); await screenshot(view + "-" + width + "-" + scale + ".png");
    }
  }
  await cdp.send("Emulation.clearDeviceMetricsOverride");
  await click("工作台"); await click("对话"); await settle("agent");
  assert.equal((await invoke("list_agent_conversations",{repositoryPath:repository,bindingId})).length, countBeforeNavigation, "navigation never creates conversations");
  await click("设置");
  await js("(() => {const el=document.querySelector('#workspace-language');Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(el,'en');el.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await until("document.body.innerText.includes('Language')", "English settings");
  await screenshot("settings-en.png"); await click("Close"); await until("document.body.innerText.includes('Goal & Plan')", "English navigation");
  await screenshot("chat-en.png");
  await click("Hide navigation"); await click("Show navigation");
  const beforeResize = await js("document.querySelector('[role=separator]').getAttribute('aria-valuenow')");
  await js("document.querySelector('[role=separator]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))");
  assert.equal(Number(await js("document.querySelector('[role=separator]').getAttribute('aria-valuenow')")), Number(beforeResize) + 16);
  await click("Settings");
  await js("document.querySelector('[role=dialog]').dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true}))");
  assert.ok(await js("document.querySelector('[role=dialog]').contains(document.activeElement)"), "keyboard focus stays inside settings");
  await js("document.querySelector('[role=dialog]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
  assert.ok(await js("!document.querySelector('[role=dialog]') && document.activeElement.getAttribute('aria-label')==='Settings'"), "Escape restores settings trigger focus");
  await js("localStorage.removeItem('adw.repositoryPath');history.replaceState(null,'','?view=tasks');location.reload()");
  await until("document.body.innerText.includes('Choose a Git project') && !document.querySelector('[data-testid=task-scope-bar]')", "unselected project entry");
  await screenshot("entry-en-dark.png");
  assert.equal(await js("document.querySelector('[data-theme]')?.getAttribute('data-theme')"), "dark", "theme survives reload");

  assert.equal(git("rev-parse", "HEAD"), head); assert.equal(git("diff", "--cached", "--binary"), index);
  evidence.gitUnchanged = true;
  await writeFile(join(repository, "result.json"), JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify({ ok: true, repository, health: evidence.health, task: evidence.task.meta.id, reviewId: evidence.reviewId, gitUnchanged: true }));
  async function screenshot(name) { const result = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true }); await writeFile(join(repository, name), Buffer.from(result.data, "base64")); }
} catch (error) {
  await writeFile(join(repository, "diagnostics.json"), JSON.stringify(diagnostics, null, 2));
  if (cdp) { console.error(await evaluate(cdp, "document.body?.innerText")); const screen = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true }); await writeFile(join(repository, "failure.png"), Buffer.from(screen.data, "base64")); }
  throw error;
} finally { cdp?.close(); app.kill(); await provider?.close(); }
