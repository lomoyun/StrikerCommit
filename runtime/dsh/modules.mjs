import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
export function packageFile(name, file) { return join(dirname(require.resolve(`${name}/package.json`)), file); }
export function moduleOf(name, file) { return import(pathToFileURL(packageFile(name, file)).href); }
