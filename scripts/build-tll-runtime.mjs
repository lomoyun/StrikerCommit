import { build } from "esbuild";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createHash } from "node:crypto";

const output = resolve("src-tauri/resources/tll");
const versions = JSON.parse(await readFile("runtime/tll/runtime-version.json", "utf8"));
if (process.version !== versions.node) throw new Error(`Build TLL with Node ${versions.node}; current runtime is ${process.version}. Update the runtime pin only as an explicit integration change.`);
await mkdir(output, { recursive: true });
const manifest = JSON.parse((await readFile("vendor/tll/source-hashes.json", "utf8")).replace(/^\uFEFF/, ""));
for (const file of manifest) {
  const bytes = (await readFile(file.path, "utf8")).replace(/\r\n/g, "\n");
  if (createHash("sha256").update(bytes).digest("hex") !== file.sha256) throw new Error(`TLL source changed without an explicit vendor update: ${file.path}`);
}
await build({ entryPoints: ["runtime/tll/main.mjs"], outfile: resolve(output, "bridge.cjs"), bundle: true,
  platform: "node", format: "cjs", target: "node20", alias: { "@trellis-lite/core": resolve("vendor/tll/core/index.ts") } });
const nodeName = process.platform === "win32" ? "node.exe" : "node";
await copyFile(process.execPath, resolve(output, nodeName));
for (const name of ["LICENSE", "COPYRIGHT", "UPSTREAM.md", "INTEGRATION.md", "source-hashes.json"]) await copyFile(`vendor/tll/${name}`, resolve(output, name));
await copyFile("runtime/tll/NODE-LICENSE", resolve(output, "NODE-LICENSE"));
await writeFile(resolve(output, "runtime.json"), JSON.stringify({ schemaVersion: 1, ...versions, platform: process.platform, arch: process.arch }, null, 2));
console.log(`TLL runtime ready (${process.platform}/${process.arch}, ${process.version})`);
