export type ReasoningEffort = 'low' | 'medium' | 'high';

export type NodecodeAction =
  | 'security_audit'
  | 'seo_meta'
  | 'summarize'
  | 'rewrite'
  | 'custom';

export type ApiKeySource = 'env' | 'config' | 'store' | 'none';

export interface NodecodePluginConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  reasoningEffort: ReasoningEffort;
  includeThinking: boolean;
  enablePromptCache: boolean;
  timeoutMs: number;
  maxRetries: number;
  maxInputChars: number;
}

export interface StoredSettings {
  baseUrl?: string;
  apiKey?: string;
  model?: string;
  reasoningEffort?: ReasoningEffort;
  includeThinking?: boolean;
  enablePromptCache?: boolean;
  timeoutMs?: number;
}

export interface PublicSettings {
  baseUrl: string;
  model: string;
  reasoningEffort: ReasoningEffort;
  includeThinking: boolean;
  enablePromptCache: boolean;
  timeoutMs: number;
  maxInputChars: number;
  hasApiKey: boolean;
  keySource: ApiKeySource;
  apiKeyPreview: string;
}

export interface EffectiveSettings extends NodecodePluginConfig {
  keySource: ApiKeySource;
}

export interface RunActionInput {
  action: NodecodeAction;
  content: string;
  instruction?: string;
  contentType?: string;
  reasoningEffort?: ReasoningEffort;
  includeThinking?: boolean;
}

export interface UsageMetrics {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cachedTokens: number;
}

export interface RunActionResult {
  action: NodecodeAction;
  model: string;
  content: string;
  reasoning: string | null;
  usage: UsageMetrics;
  latencyMs: number;
  promptCacheKey: string | null;
}

export interface ConnectionTestResult {
  ok: boolean;
  baseUrl: string;
  model: string;
  modelFound: boolean;
  availableModels: string[];
  latencyMs: number;
  error?: string;
}
