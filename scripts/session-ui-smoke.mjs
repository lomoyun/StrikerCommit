import { mkdir, rm, writeFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const host = "127.0.0.1";
const previewPort = Number(process.env.ADW_SMOKE_PORT ?? "1421");
const cdpPort = Number(process.env.ADW_SMOKE_CDP_PORT ?? "9223");
const previewUrl = `http://${host}:${previewPort}/?view=session`;
const chromePath = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const screenshotPath = resolve(
  process.env.ADW_SMOKE_SCREENSHOT ??
    ".tmp/ui-redesign/review-browser.png",
);
const userDataDir = resolve(".tmp-chrome-smoke-profile");
const nodeFetch = globalThis.fetch;
const NodeWebSocket = globalThis.WebSocket;

async function main() {
  const server = spawn(process.execPath, ["scripts/serve-dist.mjs"], {
    env: { ...process.env, ADW_PREVIEW_PORT: String(previewPort) },
    stdio: "ignore",
  });

  let chrome;
  let client;

  try {
  await waitForHttp(`http://${host}:${previewPort}/`);
  await rm(userDataDir, { force: true, recursive: true });
  await mkdir(userDataDir, { recursive: true });

  chrome = spawn(chromePath, [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--window-size=1440,900",
    `--remote-debugging-address=${host}`,
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${userDataDir}`,
    previewUrl,
  ], { stdio: "ignore" });

  const webSocketDebuggerUrl = await waitForCdp();
  client = new CdpClient(webSocketDebuggerUrl);
  await client.open();
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Page.navigate", { url: previewUrl });
  await delay(1500);

  await assertRendered(client, "initial session render");
  await clickByText(client, "Add O-Ring");
  await clickByText(client, "Refactor Selecti");
  await clickByText(client, "Fix AsyncSess");
  await clickFirstMatch(client, "Turn");
  await clickByText(client, "task.py");
  await clickByText(client, "test_task");
  await assertRendered(client, "after rapid session/turn/file switching");
  await clickByText(client, "提交准备");
  await assertCommitPrep(client);

  const screenshot = await client.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  await mkdir(resolve(screenshotPath, ".."), { recursive: true });
  await writeFile(screenshotPath, Buffer.from(screenshot.data, "base64"));

  const metrics = await evaluate(client, `(() => ({
    bodyLength: document.body.innerText.length,
    sessionCards: [...document.querySelectorAll("button")].filter((button) => (button.innerText.includes("文件") || button.innerText.includes("files")) && (button.innerText.includes("Turns") || button.innerText.includes("turns"))).length,
    separators: document.querySelectorAll('[role="separator"]').length,
    screenshotPath: ${JSON.stringify(screenshotPath)}
  }))()`);
  await clickByText(client, "审查");
  await client.send("Emulation.setDeviceMetricsOverride", { width: 640, height: 720, deviceScaleFactor: 1, mobile: false });
  await delay(250);
  const filtersFit = await evaluate(client, `(() => { const filters=document.querySelector('[data-testid="turn-filters"]'); return Boolean(filters) && filters.scrollWidth <= filters.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth; })()`);
  if (!filtersFit) throw new Error("Narrow review filters must wrap inside their panel");
  const narrow = await client.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  await writeFile(resolve(screenshotPath, "../review-640-browser.png"), Buffer.from(narrow.data, "base64"));
  console.log(`ok - session ui smoke ${JSON.stringify(metrics)}`);
  } finally {
    client?.close();
    chrome?.kill();
    server.kill();
    await delay(300);
  }
}

async function assertCommitPrep(cdp) {
  const state = await evaluate(cdp, `(() => {
    const text = document.body.innerText;
    return {
      hasCommitPlan: text.includes("提交计划"),
      hasFallbackDisclosure: text.includes("本地回退计划"),
      hasProposalStack: text.includes("提交提案"),
      hasInferredEnhancement: text.includes("AI Enhancement") && text.includes("Inferred"),
      hasCopyCommands: text.includes("全部命令") && text.includes("复制计划")
    };
  })()`);
  const missing = Object.entries(state).filter(([, value]) => !value).map(([key]) => key);
  if (missing.length) {
    throw new Error(`commit prep render failed: ${JSON.stringify(state)}`);
  }
}

async function assertRendered(cdp, label) {
  const openedDetails = await evaluate(cdp, `(() => {const b=document.querySelector('button[aria-label="显示详情"]'); if(!b)return false; b.click(); return true;})()`);
  if (openedDetails) await delay(150);
  const state = await evaluate(cdp, `(() => {
    const text = document.body.innerText;
    return {
      hasTopNav: text.includes("审查") && text.includes("提交准备") && text.includes("对话"),
      hasDemoMode: text.includes("演示模式"),
      hasTaskGrouping: text.includes("任务:") && text.includes("未分组"),
      hasSessionList: text.includes("Fix AsyncSession Loading"),
      hasTurnTimeline: text.includes("Turn 时间线") || text.includes("Turn"),
      hasDiff: text.includes("统一视图") || text.includes("Copy Diff"),
      hasInsight: text.includes("AI Insight"),
      promptCollapsed: text.includes("Prompt"),
      separators: document.querySelectorAll('[role="separator"]').length,
      visibleTextLength: text.length
    };
  })()`);

  const missing = Object.entries(state)
    .filter(([key, value]) => key !== "separators" && key !== "visibleTextLength" && !value)
    .map(([key]) => key);
  if (missing.length || state.separators < 2 || state.visibleTextLength < 1000) {
    throw new Error(`${label} failed: ${JSON.stringify(state)}`);
  }
  if (openedDetails) await evaluate(cdp, `(() => {const b=document.querySelector('[role="dialog"] button[aria-label="关闭"]') ?? document.querySelector('button[aria-label="收起详情"]'); b?.click();})()`);

}

async function clickByText(cdp, text) {
  const clicked = await evaluate(cdp, `(() => {
    const target = [...document.querySelectorAll("button")].find((button) => button.innerText.includes(${JSON.stringify(text)}));
    if (!target) return false;
    target.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`Unable to click button containing text: ${text}`);
  await delay(120);
}

async function clickFirstMatch(cdp, text) {
  const clicked = await evaluate(cdp, `(() => {
    const target = [...document.querySelectorAll("button")].find((button) => button.innerText.includes(${JSON.stringify(text)}));
    if (!target) return false;
    target.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`Unable to click any button containing text: ${text}`);
  await delay(120);
}

async function evaluate(cdp, expression) {
  const response = await cdp.send("Runtime.evaluate", {
    awaitPromise: true,
    expression,
    returnByValue: true,
  });
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.text ?? "Runtime.evaluate failed");
  }
  return response.result?.value;
}

async function waitForHttp(url) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await nodeFetch(url);
      if (response.ok) return;
    } catch {
      // Retry until the local preview server is ready.
    }
    await delay(100);
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function waitForCdp() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await nodeFetch(`http://${host}:${cdpPort}/json/list`);
      if (response.ok) {
        const json = await response.json();
        const page = json.find((target) => target.type === "page" && target.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // Retry until Chrome exposes CDP.
    }
    await delay(100);
  }
  throw new Error("Timed out waiting for Chrome DevTools Protocol");
}

class CdpClient {
  constructor(url) {
    this.nextId = 1;
    this.pending = new Map();
    this.socket = new NodeWebSocket(url);
  }

  open() {
    return new Promise((resolveOpen, rejectOpen) => {
      this.socket.addEventListener("open", resolveOpen, { once: true });
      this.socket.addEventListener("error", rejectOpen, { once: true });
      this.socket.addEventListener("message", (event) => {
        const message = JSON.parse(event.data);
        const pending = this.pending.get(message.id);
        if (!pending) return;
        this.pending.delete(message.id);
        if (message.error) {
          pending.reject(new Error(message.error.message));
          return;
        }
        pending.resolve(message.result);
      });
    });
  }

  send(method, params = {}) {
    const id = this.nextId;
    this.nextId += 1;
    const payload = JSON.stringify({ id, method, params });
    return new Promise((resolveSend, rejectSend) => {
      this.pending.set(id, { reject: rejectSend, resolve: resolveSend });
      this.socket.send(payload);
    });
  }

  close() {
    this.socket.close();
  }
}

export { CdpClient, clickByText, evaluate, waitForCdp, waitForHttp };

if (process.env.ADW_SMOKE_LIBRARY !== "1") {
  await main();
}
