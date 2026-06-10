import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const chunksDir = join(process.cwd(), "node_modules", "vite", "dist", "node", "chunks");
const target = "let safeRealpathSync = isWindows$3 ? windowsSafeRealPathSync : fs__default.realpathSync.native;";
const replacement = "let safeRealpathSync = fs__default.realpathSync;";

let patched = false;

for (const chunk of readdirSync(chunksDir).filter((name) => name.startsWith("dep-") && name.endsWith(".js"))) {
  const file = join(chunksDir, chunk);
  const source = readFileSync(file, "utf8");

  if (source.includes(replacement)) {
    console.log("Vite Windows realpath patch already applied");
    patched = true;
    break;
  }

  if (source.includes(target)) {
    writeFileSync(file, source.replace(target, replacement));
    console.log("Patched Vite Windows realpath optimization");
    patched = true;
    break;
  }
}

if (!patched) {
  throw new Error("Vite realpath patch target was not found");
}
