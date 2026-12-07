import {
  defaultConfig,
  normalizeAndValidateBaseUrl,
  validateReasoningEffort,
  validateTimeoutMs,
} from '../config';
import { maskApiKey } from './client';
import type {
  ApiKeySource,
  EffectiveSettings,
  NodecodePluginConfig,
  PublicSettings,
  StoredSettings,
} from '../types';

export interface SettingsUpdateInput {
  baseUrl?: string;
  apiKey?: string;
  clearApiKey?: boolean;
  model?: string;
  reasoningEffort?: string;
  includeThinking?: boolean;
  enablePromptCache?: boolean;
  timeoutMs?: number;
}

export function resolveEffectiveSettings(
  pluginConfig: Partial<NodecodePluginConfig>,
  stored: StoredSettings | null | undefined,
  env: Record<string, string | undefined> = process.env
): EffectiveSettings {
  const cfg = { ...defaultConfig, ...pluginConfig };
  const s = stored ?? {};

  const envKey = (env.NODECODE_API_KEY || '').trim();
  const cfgKey = (cfg.apiKey || '').trim();
  const storeKey = (s.apiKey || '').trim();

  let apiKey = '';
  let keySource: ApiKeySource = 'none';
  if (envKey) {
    apiKey = envKey;
    keySource = 'env';
  } else if (cfgKey) {
    apiKey = cfgKey;
    keySource = 'config';
  } else if (storeKey) {
    apiKey = storeKey;
    keySource = 'store';
  }

  const baseUrl = normalizeAndValidateBaseUrl(s.baseUrl || env.NODECODE_BASE_URL || cfg.baseUrl);
  const model = (s.model || env.NODECODE_MODEL || cfg.model).trim() || defaultConfig.model;
  const reasoningEffort = validateReasoningEffort(s.reasoningEffort ?? cfg.reasoningEffort);
  const timeoutMs = validateTimeoutMs(s.timeoutMs ?? cfg.timeoutMs);

  return {
    baseUrl,
    apiKey,
    keySource,
    model,
    reasoningEffort,
    includeThinking: typeof s.includeThinking === 'boolean' ? s.includeThinking : cfg.includeThinking,
    enablePromptCache:
      typeof s.enablePromptCache === 'boolean' ? s.enablePromptCache : cfg.enablePromptCache,
    timeoutMs,
    maxRetries: cfg.maxRetries,
    maxInputChars: cfg.maxInputChars,
  };
}

export function toPublicSettings(effective: EffectiveSettings): PublicSettings {
  return {
    baseUrl: effective.baseUrl,
    model: effective.model,
    reasoningEffort: effective.reasoningEffort,
    includeThinking: effective.includeThinking,
    enablePromptCache: effective.enablePromptCache,
    timeoutMs: effective.timeoutMs,
    maxInputChars: effective.maxInputChars,
    hasApiKey: Boolean(effective.apiKey),
    keySource: effective.keySource,
    apiKeyPreview: effective.apiKey ? maskApiKey(effective.apiKey) : '',
  };
}

export function buildNextStoredSettings(
  current: StoredSettings | null | undefined,
  patch: SettingsUpdateInput
): StoredSettings {
  const next: StoredSettings = { ...(current ?? {}) };

  if (patch.baseUrl !== undefined) {
    next.baseUrl = normalizeAndValidateBaseUrl(patch.baseUrl);
  }
  if (patch.model !== undefined) {
    const model = patch.model.trim();
    if (!model || model.length > 128) {
      throw new Error('Model name must be between 1 and 128 characters.');
    }
    next.model = model;
  }
  if (patch.reasoningEffort !== undefined) {
    next.reasoningEffort = validateReasoningEffort(patch.reasoningEffort);
  }
  if (patch.includeThinking !== undefined) {
    next.includeThinking = Boolean(patch.includeThinking);
  }
  if (patch.enablePromptCache !== undefined) {
    next.enablePromptCache = Boolean(patch.enablePromptCache);
  }
  if (patch.timeoutMs !== undefined) {
    next.timeoutMs = validateTimeoutMs(patch.timeoutMs);
  }
  if (patch.clearApiKey) {
    delete next.apiKey;
  } else if (typeof patch.apiKey === 'string' && patch.apiKey.trim()) {
    next.apiKey = patch.apiKey.trim();
  }

  return next;
}

const createSettingsService = ({ strapi }: { strapi: any }) => {
  const getStore = () => strapi.store({ type: 'plugin', name: 'nodecode' });

  const getPluginConfig = (): Partial<NodecodePluginConfig> => {
    const raw = strapi.config.get('plugin::nodecode', {});
    return raw && typeof raw === 'object' ? (raw as Partial<NodecodePluginConfig>) : {};
  };

  return {
    async getEffectiveSettings(): Promise<EffectiveSettings> {
      const stored = (await getStore().get({ key: 'settings' })) as StoredSettings | null;
      return resolveEffectiveSettings(getPluginConfig(), stored);
    },

    async getPublicSettings(): Promise<PublicSettings> {
      const effective = await this.getEffectiveSettings();
      return toPublicSettings(effective);
    },

    async updateSettings(patch: SettingsUpdateInput): Promise<PublicSettings> {
      const current = (await getStore().get({ key: 'settings' })) as StoredSettings | null;
      const next = buildNextStoredSettings(current, patch);
      await getStore().set({ key: 'settings', value: next });
      const effective = resolveEffectiveSettings(getPluginConfig(), next);
      return toPublicSettings(effective);
    },
  };
};

export default createSettingsService;
