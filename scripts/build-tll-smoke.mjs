import { mkdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { resolve } from "node:path";
await mkdir(".tmp", { recursive: true });
await writeFile(".tmp/tll-smoke.config.json", JSON.stringify({ identifier: "com.strikercommit.tll-integration-smoke", app: { windows: [{ title: "TLL Integration Smoke", width: 1440, height: 960, minWidth: 1024, minHeight: 720, visible: false }] } }));
async function run(args) {
  const child = spawn(process.execPath, args, { stdio: "inherit", windowsHide: true });
  const code = await new Promise((done, reject) => { child.once("error", reject); child.once("exit", done); });
  if (code !== 0) throw new Error(`Smoke command failed (${code})`);
}
await run([resolve("node_modules/@tauri-apps/cli/tauri.js"), "build", "--debug", "--no-bundle", "--config", ".tmp/tll-smoke.config.json"]);
await run(["scripts/tll-native-smoke.mjs"]);
