import { readFile, writeFile, readdir } from "node:fs/promises";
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

const compiledCommitProposalModel = join(".tmp", "review-session-test", "src", "features", "workspace", "commitProposalModel.js");
const commitProposalSource = await readFile(compiledCommitProposalModel, "utf8");
await writeFile(compiledCommitProposalModel, commitProposalSource.replace('from "./turnFileGroupingModel";', 'from "./turnFileGroupingModel.js";'));
const updatedCommitProposalSource = await readFile(compiledCommitProposalModel, "utf8");
await writeFile(compiledCommitProposalModel, updatedCommitProposalSource.replace('from "./evidenceModel";', 'from "./evidenceModel.js";'));

const compiledGitBindingModel = join(".tmp", "review-session-test", "src", "features", "workspace", "gitBindingModel.js");
const gitBindingSource = await readFile(compiledGitBindingModel, "utf8");
await writeFile(compiledGitBindingModel, gitBindingSource.replace('from "./evidenceModel";', 'from "./evidenceModel.js";'));

const compiledFactChainModel = join(".tmp", "review-session-test", "src", "features", "workspace", "factChainModel.js");
const factChainSource = await readFile(compiledFactChainModel, "utf8");
await writeFile(
  compiledFactChainModel,
  factChainSource
    .replace('from "./evidenceModel";', 'from "./evidenceModel.js";')
    .replace('from "./turnFileGroupingModel";', 'from "./turnFileGroupingModel.js";'),
);

const compiledFactChainGraphPresenter = join(".tmp", "review-session-test", "src", "features", "workspace", "factChainGraphPresenter.js");
const factChainGraphPresenterSource = await readFile(compiledFactChainGraphPresenter, "utf8");
await writeFile(compiledFactChainGraphPresenter, factChainGraphPresenterSource.replaceAll('from "./factChainModel";', 'from "./factChainModel.js";'));

const compiledBranchCycleModel = join(".tmp", "review-session-test", "src", "features", "workspace", "branchCycleModel.js");
const branchCycleSource = await readFile(compiledBranchCycleModel, "utf8");
await writeFile(
  compiledBranchCycleModel,
  branchCycleSource.replace('from "./turnFileGroupingModel";', 'from "./turnFileGroupingModel.js";'),
);

const compiledDecisionModel = join(".tmp", "review-session-test", "src", "features", "workspace", "branchCycleDecisionModel.js");
const decisionSource = await readFile(compiledDecisionModel, "utf8");
await writeFile(
  compiledDecisionModel,
  decisionSource.replace('from "./factChainModel";', 'from "./factChainModel.js";'),
);

// The workspace models import the i18n dictionaries from a parent directory
// ("../../lib/i18n/v2CopyEn"). tsc does not emit ".js" extensions, so Node ESM
// resolution fails. Rewrite those imports across every compiled model.
const compiledWorkspaceDir = join(".tmp", "review-session-test", "src", "features", "workspace");
for (const file of await readdir(compiledWorkspaceDir)) {
  if (!file.endsWith(".js")) continue;
  const compiledPath = join(compiledWorkspaceDir, file);
  const compiledSource = await readFile(compiledPath, "utf8");
  if (!compiledSource.includes('from "../../lib/i18n/v2CopyEn"')) continue;
  await writeFile(
    compiledPath,
    compiledSource.replaceAll('from "../../lib/i18n/v2CopyEn"', 'from "../../lib/i18n/v2CopyEn.js"'),
  );
}
