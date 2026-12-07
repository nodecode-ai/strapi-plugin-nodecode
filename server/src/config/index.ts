import type { NodecodePluginConfig, ReasoningEffort } from '../types';

export const DEFAULT_BASE_URL = 'https://api.nodecode.ai/v1';
export const DEFAULT_MODEL = 'nodecode-cyber-v1';
export const VALID_REASONING_EFFORTS: readonly ReasoningEffort[] = ['low', 'medium', 'high'];

export const defaultConfig: NodecodePluginConfig = {
  baseUrl: DEFAULT_BASE_URL,
  apiKey: '',
  model: DEFAULT_MODEL,
  reasoningEffort: 'low',
  includeThinking: false,
  enablePromptCache: true,
  timeoutMs: 60000,
  maxRetries: 2,
  maxInputChars: 32000,
};

function isLocalLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '[::1]' || lower === '::1';
}

function isBlockedMetadataOrZeroHost(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (lower === '0.0.0.0' || lower === '::' || lower === '169.254.169.254' || lower === 'metadata.google.internal') {
    return true;
  }
  if (lower.startsWith('169.254.') || lower.startsWith('fe80:')) {
    return true;
  }
  return false;
}

export function normalizeAndValidateBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Base URL is required.');
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Base URL must be a valid URL (for example https://api.nodecode.ai/v1).');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Base URL must not embed credentials.');
  }

  if (isBlockedMetadataOrZeroHost(parsed.hostname)) {
    throw new Error('Base URL host is not allowed.');
  }

  if (parsed.protocol === 'https:') {
    return parsed.toString().replace(/\/+$/, '');
  }

  if (parsed.protocol === 'http:' && isLocalLoopbackHost(parsed.hostname)) {
    return parsed.toString().replace(/\/+$/, '');
  }

  throw new Error('Base URL must use https:// (http:// is allowed only for localhost or 127.0.0.1).');
}

export function validateReasoningEffort(value: unknown): ReasoningEffort {
  if (typeof value === 'string' && (VALID_REASONING_EFFORTS as readonly string[]).includes(value)) {
    return value as ReasoningEffort;
  }
  throw new Error('reasoningEffort must be one of: low, medium, high.');
}

export function validateTimeoutMs(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num) || num < 5000 || num > 300000) {
    throw new Error('timeoutMs must be between 5000 and 300000 milliseconds.');
  }
  return Math.round(num);
}

const config = {
  default: defaultConfig,
  validator(userConfig: Partial<NodecodePluginConfig>) {
    if (userConfig.baseUrl !== undefined) {
      normalizeAndValidateBaseUrl(userConfig.baseUrl);
    }
    if (userConfig.reasoningEffort !== undefined) {
      validateReasoningEffort(userConfig.reasoningEffort);
    }
    if (userConfig.timeoutMs !== undefined) {
      validateTimeoutMs(userConfig.timeoutMs);
    }
    if (userConfig.maxInputChars !== undefined) {
      const n = Number(userConfig.maxInputChars);
      if (!Number.isFinite(n) || n < 500 || n > 200000) {
        throw new Error('maxInputChars must be between 500 and 200000.');
      }
    }
    if (userConfig.maxRetries !== undefined) {
      const n = Number(userConfig.maxRetries);
      if (!Number.isInteger(n) || n < 0 || n > 5) {
        throw new Error('maxRetries must be an integer between 0 and 5.');
      }
    }
  },
};

export default config;
