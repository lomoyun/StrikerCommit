import { Service } from '@deepseek-ai/cordis';
import { moduleOf } from './modules.mjs';

export async function createServices(ctx, home) {
  const model = await moduleOf('@dsh-lite/model-config', 'src/service.js');
  const connections = await moduleOf('@dsh-lite/model-config', 'src/connections.js');
  const catalog = await moduleOf('@dsh-lite/model-config', 'src/catalog.js');
  const modelPlugin = await moduleOf('@dsh-lite/model-config', 'src/index.js');
  const prompt = await moduleOf('@dsh-lite/prompt-config', 'src/service.js');
  const promptPlugin = await moduleOf('@dsh-lite/prompt-config', 'src/index.js');
  const { Workspace } = await moduleOf('@dsh-lite/workspace', 'src/index.js');
  const workspace = new Workspace(ctx, { cwd: home, home });
  ctx.settings.register('model-config-ui', modelPlugin.Config, { base: { maxTokens: 8192, modelLimits: [] } });
  ctx.settings.register(prompt.NS, promptPlugin.Config, { base: { mode: 'inherit', text: '' }, validate: prompt.validate });
  new Service(ctx, 'promptSnapshots');
  // The upstream prompt snapshot behavior, without its HTTP route registration.
  ctx.on('agent/created', ({ agent }) => {
    const snapshot = workspace.record(agent.id)?.snapshot;
    if (snapshot?.system) {
      agent.ctx.systemPrompt.variable('lite_frozen_prompt', () => snapshot.system);
      prompt.mountPrompt(agent.ctx, { mode: 'complete', text: '{{lite_frozen_prompt}}' });
    } else {
      const draft = prompt.validate(snapshot?.prompt ?? ctx.settings.get(prompt.NS));
      if (snapshot?.instructions) {
        agent.ctx.systemPrompt.variable('lite_project_instructions', () => snapshot.instructions);
        if (draft.mode === 'complete') draft.text += '\n\n{{lite_project_instructions}}';
        else agent.ctx.systemPrompt.section({ name: 'lite:project', order: 50, text: '{{lite_project_instructions}}' });
      }
      prompt.mountPrompt(agent.ctx, draft);
    }
  });
  return { workspace, operations: {
    modelState: () => model.getState(ctx),
    modelConnection: input => connections.saveConnection(ctx, input),
    modelSave: input => connections.saveModel(ctx, input),
    modelSelection: input => model.saveSelection(ctx, input),
    modelCatalog: input => catalog.fetchCatalog(ctx, input),
    promptState: () => prompt.state(ctx),
    promptPreview: input => prompt.preview(ctx, input),
    promptSave: input => prompt.save(ctx, input),
  } };
}
