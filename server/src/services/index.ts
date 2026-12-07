import settings from './settings';
import { runAction, testConnection } from './client';
import type { RunActionInput } from '../types';

const nodecode = ({ strapi }: { strapi: any }) => ({
  async testConnection() {
    const effective = await strapi.plugin('nodecode').service('settings').getEffectiveSettings();
    return testConnection(effective);
  },

  async runAction(input: RunActionInput) {
    const effective = await strapi.plugin('nodecode').service('settings').getEffectiveSettings();
    return runAction(effective, input);
  },
});

export default {
  settings,
  nodecode,
};

export {
  buildActionMessages,
  buildPromptCacheKey,
  extractCompletion,
  fetchWithRetry,
  maskApiKey,
  parseUsage,
  redactSecrets,
  runAction,
  testConnection,
  VALID_ACTIONS,
} from './client';

export {
  buildNextStoredSettings,
  resolveEffectiveSettings,
  toPublicSettings,
} from './settings';
