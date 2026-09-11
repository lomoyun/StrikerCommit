import { mkdir, rm, writeFile } from "node:fs/promises";
import { Buffer } from "node:buffer";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { installAgentMock } from "./agent-ui-smoke-fixture.mjs";

const host = "127.0.0.1";
const previewPort = Number(process.env.ADW_AGENT_SMOKE_PORT ?? "1422");
const cdpPort = Number(process.env.ADW_AGENT_SMOKE_CDP_PORT ?? "9224");
process.env.ADW_SMOKE_PORT = String(previewPort);
process.env.ADW_SMOKE_CDP_PORT = String(cdpPort);
process.env.ADW_SMOKE_LIBRARY = "1";

const {
  CdpClient,
  clickByText,
  evaluate,
  waitForCdp,
  waitForHttp,
} = await import("./session-ui-smoke.mjs");

const previewUrl = `http://${host}:${previewPort}/?view=session`;
const chromePath =
  process.env.CHROME_PATH ?? "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const screenshotPath = resolve(
  process.env.ADW_AGENT_SMOKE_SCREENSHOT ??
    ".tmp/ui-redesign/agent-browser.png",
);
const userDataDir = resolve(".tmp/ui-redesign/agent-browser-profile");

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
    await delay(1200);
    await installAgentMock(client, evaluate);
    await clickByText(client, "对话");
    await delay(300);
    await assertDesktopWorkspace(client);
    await evaluate(client, `(() => { const el=document.querySelector('select[aria-label="选择智能体"]'); const option=[...el.options].find(o=>o.textContent==="Review Worker"); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set.call(el,option.value); el.dispatchEvent(new Event("change",{bubbles:true})); })()`);
    await delay(150);
    await assertDirectConversation(client);
    await client.send("Emulation.setDeviceMetricsOverride", {
      width: 375,
      height: 812,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await delay(150);
    await openMobileAgentRail(client);
    await assertMobileWorkspace(client);
    const screenshot = await client.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
    });
    await mkdir(resolve(screenshotPath, ".."), { recursive: true });
    await writeFile(screenshotPath, Buffer.from(screenshot.data, "base64"));
    console.log(`ok - agent workspace smoke ${JSON.stringify({
      desktop: true,
      mobile: true,
      screenshotPath,
    })}`);
  } finally {
    client?.close();
    chrome?.kill();
    server.kill();
    await delay(300);
  }
}

function launchChrome() {
  return spawn(chromePath, [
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
}

function spawnServer() {
  return spawn(process.execPath, ["scripts/serve-dist.mjs"], {
    env: { ...process.env, ADW_PREVIEW_PORT: String(previewPort) },
    stdio: "ignore",
  });
}

async function assertDesktopWorkspace(client) {
  const state = await evaluate(client, `(() => {
    const text = document.body.innerText;
    const textarea = document.querySelector("textarea");

    return {
      hasAgents: Boolean(document.querySelector('select[aria-label="选择智能体"]')),
      hasConversation: text.includes("Ready to route work with confirmation."),
      hasDetailsToggle: Boolean(document.querySelector('button[aria-label="显示详情"]')),
      hasComposerContext: text.includes("转交任务"),
      hasResizableNavigation: document.querySelectorAll('[role="separator"]').length >= 1,
      composerHeight: textarea?.getBoundingClientRect().height ?? 0
    };
  })()`);
  const missing = Object.entries(state)
    .filter(([key, value]) => key !== "composerHeight" && !value)
    .map(([key]) => key);
  if (missing.length || state.composerHeight < 44) {
    throw new Error(`desktop Agent workspace failed: ${JSON.stringify(state)}`);
  }
  await clickAriaLabel(client, "添加智能体");
  const dialog = await evaluate(client, `(() => {
    const text = document.body.innerText;
    return text.includes("模板名称") && text.includes("可执行程序") &&
      text.includes("能力") && text.includes("项目内名称");
  })()`);
  if (!dialog) throw new Error("Agent template dialog did not render");
  await clickByText(client, "取消");
}

async function assertDirectConversation(client) {
  await clickAriaLabel(client, "显示详情");
  await evaluate(client, `[...document.querySelectorAll("summary")].find(el=>el.textContent==="运行详情").click()`);
  const state = await evaluate(client, `(() => {
    const text = document.body.innerText;
    return {
      hasDirectThread: text.includes("Review thread") && text.includes("Ready for direct review."),
      hasProcessControl: text.includes("启动进程"),
      hasRouting: text.includes("转交任务"),
      hasDirectMode: document.querySelector('select[aria-label="选择智能体"]')?.selectedOptions[0]?.textContent === "Review Worker"
    };
  })()`);
  if (Object.values(state).some((value) => !value)) {
    throw new Error(`direct Agent conversation failed: ${JSON.stringify(state)}`);
  }
}

async function openMobileAgentRail(client) {
  const opened = await evaluate(client, `(() => {
    const target = [...document.querySelectorAll("main button")]
      .find((button) => button.getAttribute("aria-label") === "显示导航");
    if (!target) return false;
    target.click();
    return true;
  })()`);
  if (!opened) throw new Error("mobile Agent rail button was not available");
  await delay(120);
}

async function assertMobileWorkspace(client) {
  const state = await evaluate(client, `(() => {
    const worker = document.querySelector('[role="dialog"] select[aria-label="选择智能体"]');
    worker?.focus();
    const textarea = document.querySelector("textarea");
    return {
      hasRail: document.body.innerText.includes("会话") && Boolean(worker),
      focusedAgent: document.activeElement === worker,
      agentTargetHeight: worker?.getBoundingClientRect().height ?? 0,
      composerHeight: textarea?.getBoundingClientRect().height ?? 0,
      noHorizontalOverflow: document.documentElement.scrollWidth <= window.innerWidth
    };
  })()`);
  if (
    !state.hasRail ||
    !state.focusedAgent ||
    !state.noHorizontalOverflow ||
    state.agentTargetHeight < 32 ||
    state.composerHeight < 44
  ) {
    throw new Error(`mobile Agent workspace failed: ${JSON.stringify(state)}`);
  }
}

async function clickAriaLabel(client, label) {
  const clicked = await evaluate(client, `(() => {
    const target = [...document.querySelectorAll("button")]
      .find((button) => button.getAttribute("aria-label") === ${JSON.stringify(label)});
    if (!target) return false;
    target.click();
    return true;
  })()`);
  if (!clicked) throw new Error(`Unable to click button labelled: ${label}`);
  await delay(120);
}

await main();
