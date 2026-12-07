import { normalizeAndValidateBaseUrl } from '../config';
import type {
  ConnectionTestResult,
  EffectiveSettings,
  NodecodeAction,
  RunActionInput,
  RunActionResult,
  UsageMetrics,
} from '../types';

export const VALID_ACTIONS: readonly NodecodeAction[] = [
  'security_audit',
  'seo_meta',
  'summarize',
  'rewrite',
  'custom',
];

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

export interface ChatMessage {
  role: 'system' | 'user';
  content: string;
}

export function redactSecrets(input: string, apiKey?: string): string {
  let out = input || '';
  if (apiKey && apiKey.length >= 6) {
    out = out.split(apiKey).join('[REDACTED]');
  }
  out = out.replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [REDACTED]');
  out = out.replace(/\b(nc|sk|pk|key)_[A-Za-z0-9_-]{8,}\b/g, '$1_[REDACTED]');
  return out;
}

export function maskApiKey(apiKey: string): string {
  const trimmed = apiKey.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 8) return '****';
  return `${trimmed.slice(0, 4)}...${trimmed.slice(-4)}`;
}

export function buildPromptCacheKey(contentType: string | undefined, action: NodecodeAction): string {
  const safeCt = (contentType || 'workbench')
    .toLowerCase()
    .replace(/[^a-z0-9._:-]+/g, '-')
    .slice(0, 64);
  return `strapi:nodecode:${safeCt}:${action}`;
}

export function buildActionMessages(input: RunActionInput): ChatMessage[] {
  const content = input.content.trim();
  const contentTypeNote = input.contentType ? `Strapi content type: ${input.contentType}\n\n` : '';

  switch (input.action) {
    case 'security_audit':
      return [
        {
          role: 'system',
          content:
            'You are a senior application security reviewer auditing draft CMS content before publication. ' +
            'Identify accidentally leaked API keys, tokens, credentials, private URLs, sensitive PII, raw <script> or XSS vectors, ' +
            'and insecure code snippets. Report findings concisely with severity (High/Medium/Low), exact issue, and concrete fix. ' +
            'If no security or privacy issues are found, state "No security issues found." clearly. Do not invent issues.',
        },
        {
          role: 'user',
          content: `${contentTypeNote}Audit this CMS entry content before publishing:\n\n${content}`,
        },
      ];

    case 'seo_meta':
      return [
        {
          role: 'system',
          content:
            'You write crisp, factual SEO metadata for web pages. ' +
            'Return plain text with:\n' +
            'Title: (<= 60 characters)\n' +
            'Meta description: (120-155 characters)\n' +
            'Slug suggestion: (kebab-case)\n' +
            'Key topics: (3-5 comma-separated keywords)\n' +
            'Avoid hype, fluff, and fabricated claims.',
        },
        {
          role: 'user',
          content: `${contentTypeNote}Generate SEO metadata for this entry:\n\n${content}`,
        },
      ];

    case 'summarize':
      return [
        {
          role: 'system',
          content:
            'Summarize the provided CMS content into a concise 2-4 sentence executive summary followed by up to 4 factual bullet points. ' +
            'Preserve exact numbers and technical terms. Do not add claims not present in the source.',
        },
        {
          role: 'user',
          content: `${contentTypeNote}Summarize this entry:\n\n${content}`,
        },
      ];

    case 'rewrite':
      return [
        {
          role: 'system',
          content:
            'Edit the provided CMS copy for clarity, structure, and conciseness while preserving all factual details, links, and code blocks. ' +
            'Output only the revised copy.',
        },
        {
          role: 'user',
          content: `${contentTypeNote}Tighten and clarify this content:\n\n${content}`,
        },
      ];

    case 'custom': {
      const instruction = (input.instruction || '').trim();
      return [
        {
          role: 'system',
          content:
            'You are an AI assistant inside Strapi CMS. Follow the editor instruction accurately using the provided entry context. ' +
            'Be concise, factual, and preserve code or Markdown formatting when relevant.',
        },
        {
          role: 'user',
          content: `${contentTypeNote}Instruction: ${instruction}\n\nEntry content:\n${content}`,
        },
      ];
    }
  }
}

export function parseUsage(raw: unknown): UsageMetrics {
  const u = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const details =
    u.prompt_tokens_details && typeof u.prompt_tokens_details === 'object'
      ? (u.prompt_tokens_details as Record<string, unknown>)
      : {};
  const promptTokens = Number(u.prompt_tokens) || 0;
  const completionTokens = Number(u.completion_tokens) || 0;
  const totalTokens = Number(u.total_tokens) || promptTokens + completionTokens;
  const cachedTokens = Number(details.cached_tokens ?? u.cached_tokens) || 0;
  return { promptTokens, completionTokens, totalTokens, cachedTokens };
}

export function extractCompletion(
  payload: unknown,
  includeThinking: boolean
): { content: string; reasoning: string | null; model: string; usage: UsageMetrics } {
  const data = (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>;
  const choices = Array.isArray(data.choices) ? data.choices : [];
  const first = (choices[0] && typeof choices[0] === 'object' ? choices[0] : {}) as Record<string, unknown>;
  const msg = (first.message && typeof first.message === 'object' ? first.message : {}) as Record<string, unknown>;

  let content = typeof msg.content === 'string' ? msg.content : '';
  let reasoning: string | null = null;
  if (typeof msg.reasoning === 'string' && msg.reasoning.trim()) {
    reasoning = msg.reasoning.trim();
  } else if (typeof msg.reasoning_content === 'string' && msg.reasoning_content.trim()) {
    reasoning = msg.reasoning_content.trim();
  }

  // Some OpenAI-compatible backends wrap reasoning inside <think>...</think>
  if (!reasoning && content.includes('<think>') && content.includes('</think>')) {
    const match = content.match(/<think>([\s\S]*?)<\/think>/i);
    if (match) {
      reasoning = match[1].trim() || null;
      content = content.replace(/<think>[\s\S]*?<\/think>/i, '').trim();
    }
  }

  return {
    content: content.trim(),
    reasoning: includeThinking ? reasoning : null,
    model: typeof data.model === 'string' ? data.model : '',
    usage: parseUsage(data.usage),
  };
}

function parseRetryAfterMs(headerVal: string | null): number | null {
  if (!headerVal) return null;
  const seconds = Number(headerVal);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(seconds * 1000, 15000);
  }
  const ts = Date.parse(headerVal);
  if (!Number.isNaN(ts)) {
    return Math.max(0, Math.min(ts - Date.now(), 15000));
  }
  return null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options: { timeoutMs: number; maxRetries: number; apiKey?: string; fetchImpl?: typeof fetch }
): Promise<Response> {
  const fetchFn = options.fetchImpl ?? fetch;
  let lastError: Error | null = null;

  for (let attempt = 0; attempt <= options.maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);

    try {
      const response = await fetchFn(url, { ...init, signal: controller.signal });
      clearTimeout(timer);

      if (response.ok || !RETRYABLE_STATUSES.has(response.status) || attempt === options.maxRetries) {
        return response;
      }

      const retryAfter = parseRetryAfterMs(response.headers.get('retry-after'));
      const backoff = retryAfter ?? Math.min(500 * 2 ** attempt + Math.floor(Math.random() * 200), 10000);
      await sleep(backoff);
    } catch (err) {
      clearTimeout(timer);
      const rawMsg = err instanceof Error ? err.message : String(err);
      const safeMsg = redactSecrets(rawMsg, options.apiKey);
      lastError = new Error(
        err instanceof Error && err.name === 'AbortError'
          ? `Upstream request timed out after ${options.timeoutMs} ms.`
          : `Upstream request failed: ${safeMsg}`
      );
      if (attempt === options.maxRetries) {
        throw lastError;
      }
      const backoff = Math.min(400 * 2 ** attempt + Math.floor(Math.random() * 150), 8000);
      await sleep(backoff);
    }
  }

  throw lastError ?? new Error('Upstream request failed.');
}

function buildAuthHeaders(apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (apiKey.trim()) {
    headers.Authorization = `Bearer ${apiKey.trim()}`;
  }
  return headers;
}

export async function testConnection(
  settings: EffectiveSettings,
  fetchImpl?: typeof fetch
): Promise<ConnectionTestResult> {
  const baseUrl = normalizeAndValidateBaseUrl(settings.baseUrl);
  const started = Date.now();
  try {
    const res = await fetchWithRetry(
      `${baseUrl}/models`,
      { method: 'GET', headers: buildAuthHeaders(settings.apiKey) },
      {
        timeoutMs: Math.min(settings.timeoutMs, 20000),
        maxRetries: 1,
        apiKey: settings.apiKey,
        fetchImpl,
      }
    );
    const latencyMs = Date.now() - started;
    const text = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        baseUrl,
        model: settings.model,
        modelFound: false,
        availableModels: [],
        latencyMs,
        error: `HTTP ${res.status}: ${redactSecrets(text.slice(0, 300), settings.apiKey)}`,
      };
    }

    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      return {
        ok: false,
        baseUrl,
        model: settings.model,
        modelFound: false,
        availableModels: [],
        latencyMs,
        error: 'Endpoint returned non-JSON response for /models.',
      };
    }

    const list = Array.isArray(parsed.data) ? parsed.data : [];
    const availableModels = list
      .map((item) => (item && typeof item === 'object' ? (item as Record<string, unknown>).id : null))
      .filter((id): id is string => typeof id === 'string')
      .slice(0, 50);

    return {
      ok: true,
      baseUrl,
      model: settings.model,
      modelFound: availableModels.length === 0 || availableModels.includes(settings.model),
      availableModels,
      latencyMs,
    };
  } catch (err) {
    return {
      ok: false,
      baseUrl,
      model: settings.model,
      modelFound: false,
      availableModels: [],
      latencyMs: Date.now() - started,
      error: redactSecrets(err instanceof Error ? err.message : String(err), settings.apiKey),
    };
  }
}

export async function runAction(
  settings: EffectiveSettings,
  input: RunActionInput,
  fetchImpl?: typeof fetch
): Promise<RunActionResult> {
  if (!(VALID_ACTIONS as readonly string[]).includes(input.action)) {
    throw new Error(`Unsupported action "${input.action}".`);
  }
  const content = (input.content || '').trim();
  if (!content) {
    throw new Error('Content cannot be empty.');
  }
  if (content.length > settings.maxInputChars) {
    throw new Error(`Content exceeds maximum length of ${settings.maxInputChars} characters.`);
  }
  if (input.action === 'custom' && !(input.instruction || '').trim()) {
    throw new Error('A custom instruction is required for the custom action.');
  }

  const baseUrl = normalizeAndValidateBaseUrl(settings.baseUrl);
  const messages = buildActionMessages(input);
  const effort = input.reasoningEffort ?? settings.reasoningEffort;
  const includeThinking = input.includeThinking ?? settings.includeThinking;
  const promptCacheKey = settings.enablePromptCache
    ? buildPromptCacheKey(input.contentType, input.action)
    : null;

  const body: Record<string, unknown> = {
    model: settings.model,
    messages,
    reasoning_effort: effort,
  };
  if (promptCacheKey) {
    body.prompt_cache_key = promptCacheKey;
  }

  const started = Date.now();
  const res = await fetchWithRetry(
    `${baseUrl}/chat/completions`,
    {
      method: 'POST',
      headers: buildAuthHeaders(settings.apiKey),
      body: JSON.stringify(body),
    },
    {
      timeoutMs: settings.timeoutMs,
      maxRetries: settings.maxRetries,
      apiKey: settings.apiKey,
      fetchImpl,
    }
  );
  const latencyMs = Date.now() - started;
  const rawText = await res.text();

  if (!res.ok) {
    throw new Error(`Model API returned HTTP ${res.status}: ${redactSecrets(rawText.slice(0, 300), settings.apiKey)}`);
  }

  let json: unknown;
  try {
    json = JSON.parse(rawText);
  } catch {
    throw new Error('Model API returned invalid JSON.');
  }

  const extracted = extractCompletion(json, includeThinking);
  return {
    action: input.action,
    model: extracted.model || settings.model,
    content: extracted.content,
    reasoning: extracted.reasoning,
    usage: extracted.usage,
    latencyMs,
    promptCacheKey,
  };
}
