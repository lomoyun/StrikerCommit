import { cp, mkdir, readFile, writeFile, readdir, lstat, realpath, rm } from 'node:fs/promises';
import { resolve, join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

if (process.version !== 'v22.20.0') throw new Error('Build DSH with Node v22.20.0');
const runtime = resolve('runtime/dsh'); const output = resolve('src-tauri/resources/dsh');
const hashes = JSON.parse(await readFile('vendor/dsh-lite/source-hashes.json', 'utf8'));
for (const [file, expected] of Object.entries(hashes)) {
  const content = (await readFile(join('vendor/dsh-lite', file), 'utf8')).replaceAll('\r\n', '\n');
  if (createHash('sha256').update(content).digest('hex') !== expected) throw new Error(`DSH Lite source changed: ${file}`);
}
const install = spawnSync(process.execPath, [resolve('node_modules/pnpm/bin/pnpm.cjs'), '--dir', runtime, 'install', '--frozen-lockfile', '--ignore-scripts'], { stdio: 'inherit', windowsHide: true, env: { ...process.env, CI: 'true' } });
if (install.status !== 0) throw new Error('Unable to prepare the locked DSH dependency tree');
await mkdir(output, { recursive: true });
const dependenciesDigest = createHash('sha256').update(await readFile(join(runtime, 'pnpm-lock.yaml'))).update(JSON.stringify(hashes)).update(process.platform + process.arch).digest('hex');
const previous = JSON.parse(await readFile(join(output, 'runtime.json'), 'utf8').catch(() => '{}'));
if (previous.dependenciesDigest !== dependenciesDigest) {
  const parent = await realpath(resolve('src-tauri/resources'));
  if (relative(parent, await realpath(output)) !== 'dsh') throw new Error('Unexpected generated runtime directory');
  // Only generated build output, never source snapshots or application data.
  await rm(output, { recursive: true }); await mkdir(output);
}
for (const file of await readdir(runtime)) {
  if (file.endsWith('.mjs') || file === 'package.json' || file === 'desktop-profile.json' || file === 'pnpm-lock.yaml') await cp(join(runtime, file), join(output, file));
}
// Hoisted production files avoid virtual-store peer paths in Windows installers.
// Refuse links pointing outside the locked runtime; never package source homes.
async function checkLinks(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name === '.bin') continue;
    const path = join(directory, entry.name); const stat = await lstat(path);
    if (stat.isSymbolicLink()) {
      const target = await realpath(path);
      if (relative(runtime, target).startsWith('..')) throw new Error('External runtime dependency link: ' + path);
    } else if (stat.isDirectory()) await checkLinks(path);
  }
}
if (previous.dependenciesDigest !== dependenciesDigest) {
  await checkLinks(join(runtime, 'node_modules'));
  await cp(join(runtime, 'node_modules'), join(output, 'node_modules'), { recursive: true, dereference: true, filter: path => !path.split(/[\\/]/).some(part => ['.bin', '.pnpm'].includes(part)) });
}
await cp('vendor/dsh-lite/UPSTREAM.md', join(output, 'UPSTREAM.md'));
await cp('vendor/dsh-lite/source-hashes.json', join(output, 'source-hashes.json'));
await writeFile(join(output, 'runtime.json'), JSON.stringify({ schemaVersion: 1, node: process.version, dsh: '0.1.2-rc.1', sourceHead: '596ab22', platform: process.platform, arch: process.arch, dependenciesDigest }, null, 2));
console.log('DSH desktop runtime prepared with locked dependencies');
