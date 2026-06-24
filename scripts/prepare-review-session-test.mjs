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
