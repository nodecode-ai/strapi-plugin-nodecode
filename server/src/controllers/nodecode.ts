import { VALID_ACTIONS, redactSecrets } from '../services/client';
import { validateReasoningEffort } from '../config';
import type { NodecodeAction, ReasoningEffort, RunActionInput } from '../types';
import type { SettingsUpdateInput } from '../services/settings';

const nodecodeController = ({ strapi }: { strapi: any }) => ({
  async getSettings(ctx: any) {
    const data = await strapi.plugin('nodecode').service('settings').getPublicSettings();
    ctx.body = { data };
  },

  async updateSettings(ctx: any) {
    const body = (ctx.request?.body ?? {}) as Record<string, unknown>;
    const patch: SettingsUpdateInput = {};

    if (typeof body.baseUrl === 'string') patch.baseUrl = body.baseUrl;
    if (typeof body.apiKey === 'string') patch.apiKey = body.apiKey;
    if (typeof body.clearApiKey === 'boolean') patch.clearApiKey = body.clearApiKey;
    if (typeof body.model === 'string') patch.model = body.model;
    if (typeof body.reasoningEffort === 'string') patch.reasoningEffort = body.reasoningEffort;
    if (typeof body.includeThinking === 'boolean') patch.includeThinking = body.includeThinking;
    if (typeof body.enablePromptCache === 'boolean') patch.enablePromptCache = body.enablePromptCache;
    if (body.timeoutMs !== undefined) patch.timeoutMs = Number(body.timeoutMs);

    try {
      const data = await strapi.plugin('nodecode').service('settings').updateSettings(patch);
      ctx.body = { data };
    } catch (err) {
      ctx.badRequest(err instanceof Error ? err.message : 'Invalid settings payload.');
    }
  },

  async testConnection(ctx: any) {
    const result = await strapi.plugin('nodecode').service('nodecode').testConnection();
    ctx.body = { data: result };
  },

  async runAction(ctx: any) {
    const body = (ctx.request?.body ?? {}) as Record<string, unknown>;
    const action = typeof body.action === 'string' ? body.action : '';
    if (!(VALID_ACTIONS as readonly string[]).includes(action)) {
      return ctx.badRequest(`Invalid action. Expected one of: ${VALID_ACTIONS.join(', ')}.`);
    }

    const content = typeof body.content === 'string' ? body.content : '';
    if (!content.trim()) {
      return ctx.badRequest('content is required.');
    }

    let reasoningEffort: ReasoningEffort | undefined;
    if (body.reasoningEffort !== undefined && body.reasoningEffort !== '') {
      try {
        reasoningEffort = validateReasoningEffort(body.reasoningEffort);
      } catch (err) {
        return ctx.badRequest(err instanceof Error ? err.message : 'Invalid reasoningEffort.');
      }
    }

    const input: RunActionInput = {
      action: action as NodecodeAction,
      content,
      instruction: typeof body.instruction === 'string' ? body.instruction : undefined,
      contentType: typeof body.contentType === 'string' ? body.contentType : undefined,
      reasoningEffort,
      includeThinking:
        typeof body.includeThinking === 'boolean' ? body.includeThinking : undefined,
    };

    try {
      const data = await strapi.plugin('nodecode').service('nodecode').runAction(input);
      ctx.body = { data };
    } catch (err) {
      const msg = redactSecrets(err instanceof Error ? err.message : 'Failed to run Nodecode AI action.');
      ctx.badRequest(msg);
    }
  },
});

export default nodecodeController;
