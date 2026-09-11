import { mkdir, rm, writeFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const host = "127.0.0.1";
const previewPort = Number(process.env.ADW_OVERVIEW_SMOKE_PORT ?? "1423");
const cdpPort = Number(process.env.ADW_OVERVIEW_SMOKE_CDP_PORT ?? "9225");
process.env.ADW_SMOKE_PORT = String(previewPort);
process.env.ADW_SMOKE_CDP_PORT = String(cdpPort);
process.env.ADW_SMOKE_LIBRARY = "1";

const { CdpClient, evaluate, waitForCdp, waitForHttp } = await import("./session-ui-smoke.mjs");
const previewUrl = `http://${host}:${previewPort}/?view=overview`;
const chromePath = process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const outputDir = resolve(".tmp/ui-redesign/overview");
const userDataDir = resolve(".tmp-chrome-overview-smoke-profile");

async function main() {
  const server = spawnServer();
  let chrome;
  let client;
  try {
    await waitForHttp(`http://${host}:${previewPort}/`);
    await rm(userDataDir, { force: true, recursive: true });
    await mkdir(userDataDir, { recursive: true });
    chrome = launchChrome();
    client = new CdpClient(await waitForCdp());
    await client.open();
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Page.navigate", { url: previewUrl });
    await delay(1000);
    await mkdir(outputDir, { recursive: true });
    const cases = [
      { width: 1024, height: 900, theme: "light", language: "zh" },
      { width: 1280, height: 900, theme: "dark", language: "en" },
      { width: 1440, height: 900, theme: "light", language: "zh" },
    ];
    for (const item of cases) await captureCase(client, item);
    console.log(`ok - overview ui smoke ${JSON.stringify({ cases, outputDir })}`);
  } finally {
    client?.close();
    chrome?.kill();
    server.kill();
    await delay(300);
    await rm(userDataDir, { force: true, recursive: true });
  }
}

async function captureCase(client, item) {
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: item.width, height: item.height, deviceScaleFactor: 1, mobile: false,
  });
  await evaluate(client, `(() => {
    localStorage.setItem("adw.theme", ${JSON.stringify(item.theme)});
    localStorage.setItem("adw.language", ${JSON.stringify(item.language)});
    location.reload();
  })()`);
  await delay(900);
  await evaluate(client, `(() => {
    const summary = document.querySelector('section[aria-label="Current Decisions"], section[aria-label="当前待处理"]');
    const decision = summary?.querySelector("button");
    if (decision) decision.click();
    else document.querySelector('button[aria-label*="evidence"]')?.focus();
  })()`);
  await delay(80);
  const state = await evaluate(client, `(() => {
    const text = document.body.innerText;
    const stageLabels = ["Branch", "Session", "Turn", "File", "Commit"];
    const nodeButtons = [...document.querySelectorAll('button[aria-label*="evidence"]')];
    return {
      hasCycle: Boolean(document.querySelector("h1")) && (text.includes("周期基线") || text.toLowerCase().includes("cycle base")),
      hasLifecycle: text.includes("开发生命周期进度") || text.includes("Lifecycle progress"),
      hasEvidence: text.includes("证据闭环") || text.includes("Evidence closure"),
      hasDecisions: Boolean(document.querySelector('section[aria-label="Current Decisions"], section[aria-label="当前待处理"]')),
      hasDecisionInspector: Boolean(document.querySelector('aside[aria-label="Decision Inspector"], aside[aria-label="决策检查器"]')),
      hasStages: stageLabels.every((label) => text.includes(label)),
      keyboardNodes: nodeButtons.length,
      hasNodeInspector: text.includes("事实层") || text.toLowerCase().includes("truth layer"),
      hasDecisionDetail: text.includes("Why it appeared") || text.includes("为什么出现"),
      noDocumentOverflow: document.documentElement.scrollWidth <= window.innerWidth,
      width: window.innerWidth,
      bodyPreview: text.slice(0, 240),
      location: location.href,
    };
  })()`);
  if (!state.hasCycle || !state.hasLifecycle || !state.hasEvidence || !state.hasDecisions || !state.hasDecisionInspector || !state.hasStages || (!state.hasNodeInspector && !state.hasDecisionDetail) || !state.noDocumentOverflow || state.keyboardNodes < 5) {
    throw new Error(`Overview render failed: ${JSON.stringify(state)}`);
  }
  const screenshot = await client.send("Page.captureScreenshot", { format: "jpeg", fromSurface: true, quality: 72 });
  const path = resolve(outputDir, `overview-${item.width}-${item.theme}.jpg`);
  await writeFile(path, Buffer.from(screenshot.data, "base64"));
  const thumbnail = await client.send("Page.captureScreenshot", {
    format: "jpeg", fromSurface: true, quality: 55,
    clip: { x: 0, y: 0, width: item.width, height: item.height, scale: 0.35 },
  });
  await writeFile(resolve(outputDir, `overview-${item.width}-${item.theme}-thumb.jpg`), Buffer.from(thumbnail.data, "base64"));
}

function launchChrome() {
  return spawn(chromePath, [
    "--headless=new", "--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage",
    "--window-size=1440,900", `--remote-debugging-address=${host}`,
    `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${userDataDir}`, previewUrl,
  ], { stdio: "ignore" });
}

function spawnServer() {
  return spawn(process.execPath, ["scripts/serve-dist.mjs"], {
    env: { ...process.env, ADW_PREVIEW_PORT: String(previewPort) }, stdio: "ignore",
  });
}

await main();
