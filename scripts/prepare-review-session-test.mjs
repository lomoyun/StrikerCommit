import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const compiledModel = join(".tmp", "review-session-test", "src", "features", "workspace", "v2Model.js");
const source = await readFile(compiledModel, "utf8");
await writeFile(
  compiledModel,
  source
    .replace('from "./persistedActivityModel";', 'from "./persistedActivityModel.js";')
    .replace('from "./reviewSessionModel";', 'from "./reviewSessionModel.js";'),
);

const compiledPersistedModel = join(".tmp", "review-session-test", "src", "features", "workspace", "persistedActivityModel.js");
const persistedSource = await readFile(compiledPersistedModel, "utf8");
await writeFile(compiledPersistedModel, persistedSource.replace('from "./reviewSessionModel";', 'from "./reviewSessionModel.js";'));
