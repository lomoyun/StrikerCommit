import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";

const entry = resolve("src/main.tsx");
const legacyFiles = new Set([
  "src/features/changes/ChangeExplorer.tsx",
  "src/features/cleanup/CleanupPanel.tsx",
  "src/features/commit/CommitPanel.tsx",
  "src/features/diff-viewer/DiffViewer.tsx",
  "src/features/summary/SummaryPanel.tsx",
  "src/features/timeline/TimelinePanel.tsx",
  "src/features/workspace/BottomPanel.tsx",
  "src/features/workspace/InsightPanel.tsx",
  "src/features/workspace/StatusBar.tsx",
  "src/features/workspace/V2ActivityBar.tsx",
  "src/features/workspace/V2CommitRail.tsx",
  "src/features/workspace/V2GitBoard.tsx",
].map((file) => resolve(file)));
const visited = new Set();
const queue = [entry];

while (queue.length) {
  const file = queue.shift();
  if (!file || visited.has(file)) continue;
  visited.add(file);
  const source = await readFile(file, "utf8");
  for (const specifier of localImports(source)) {
    const dependency = await resolveModule(file, specifier);
    if (dependency) queue.push(dependency);
  }
}

const reachedLegacy = [...legacyFiles].filter((file) => visited.has(file));
if (reachedLegacy.length) {
  console.error(`Legacy UI boundary failed:\n${reachedLegacy.join("\n")}`);
  process.exitCode = 1;
} else {
  console.log(`ok - active UI graph contains ${visited.size} modules and reaches no legacy surface`);
}

function localImports(source) {
  const matches = source.matchAll(/(?:from\s+|import\s+)["']([^"']+)["']/g);
  return [...matches].map((match) => match[1]).filter((specifier) => specifier.startsWith("."));
}

async function resolveModule(importer, specifier) {
  const base = resolve(importer, "..", specifier);
  const candidates = extname(base) ? [base] : [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, resolve(base, "index.ts"), resolve(base, "index.tsx")];
  for (const candidate of candidates) {
    try {
      await readFile(candidate);
      return candidate;
    } catch {
      // Try the next supported TypeScript/JavaScript module shape.
    }
  }
  return null;
}
