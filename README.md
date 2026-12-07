# Nodecode Cyber AI for Strapi 5 (`strapi-plugin-nodecode`)

Zero-data-retention AI content drafting, SEO metadata generation, and pre-publish security & PII auditing inside the Strapi 5 Admin Panel and Content Manager.

Built by Foresight Labs (based in the EU) for [Nodecode](https://nodecode.ai/) and [Cyber v1](https://nodecode.ai/cyber) - and compatible with any OpenAI-compatible API endpoint (including local Ollama or vLLM servers), with zero paywalled plugin features and zero telemetry.

## Features

- **Pre-publish Security & PII Audit:** Scan draft Strapi entries (rich text blocks, Markdown, JSON, and code snippets) for accidentally leaked API keys, credentials, sensitive PII, raw `<script>` / XSS vectors, and insecure snippets before publishing.
- **SEO Metadata Generator:** Generate concise titles (`<= 60` chars), meta descriptions (`120-155` chars), kebab-case slugs, and key topics directly from entry content.
- **Summarize, Rewrite & Custom Prompts:** Tighten technical documentation or run custom instructions on any Strapi 5 document right from the Content Manager Edit View side panel (`addEditViewSidePanel`) or the dedicated **Nodecode AI** workbench.
- **Native Cyber v1 Controls:** Configure `reasoning_effort` (`low`, `medium`, `high`), optional reasoning trace display, and per-content-type `prompt_cache_key` caching for fast, low-cost repeated runs.
- **Architectural Zero Data Retention:** When paired with [Cyber v1](https://nodecode.ai/cyber), prompts and CMS drafts are processed under [Zero Data Retention](https://nodecode.ai/zero-data-retention) with zero prompt logging.
- **Security-First Design:**
  - Zero third-party runtime dependencies (`npm audit --omit=dev` clean).
  - Strictly admin-authenticated RBAC routes (`plugin::nodecode.read`, `plugin::nodecode.use`, `plugin::nodecode.settings`) - zero unprotected public API routes.
  - Environment-first API key resolution (`NODECODE_API_KEY`); stored keys are write-only and never echoed back to the browser.
  - SSRF-safe Base URL validation (`https://` required; `http://` restricted strictly to `localhost` / `127.0.0.1` for local inference; metadata IPs blocked).
  - Automatic secret redaction in error messages, explicit request timeouts, and exponential backoff retries honoring `Retry-After`.
  - Built 100% with Strapi Design System v2 (`@strapi/design-system` `^2.0.0`).

## Prerequisites

- Strapi `^5.0.0`
- Node.js `>=18.0.0`
- An API key for [Nodecode Cyber v1](https://nodecode.ai/docs/cyber) (free tier available - see [pricing](https://nodecode.ai/docs/pricing)), or any local/remote OpenAI-compatible endpoint.

## Installation

```bash
npm install strapi-plugin-nodecode
```

## Configuration

### 1. Environment variable (recommended)

Set `NODECODE_API_KEY` in your Strapi `.env` file:

```env
NODECODE_API_KEY=nc_your_api_key_here
```

### 2. Enable in `config/plugins.ts`

```ts
export default ({ env }) => ({
  nodecode: {
    enabled: true,
    config: {
      baseUrl: env('NODECODE_BASE_URL', 'https://api.nodecode.ai/v1'),
      apiKey: env('NODECODE_API_KEY', ''),
      model: env('NODECODE_MODEL', 'nodecode-cyber-v1'),
      reasoningEffort: 'low',
      includeThinking: false,
      enablePromptCache: true,
      timeoutMs: 60000,
    },
  },
});
```

### 3. Configure & verify in Strapi Admin

1. Rebuild and start your Strapi 5 app (`npm run build && npm run develop`).
2. Open **Settings -> Nodecode Cyber AI -> Configuration**.
3. Click **Test connection** to verify `GET /v1/models` connectivity and model availability.
4. Assign plugin permissions under **Settings -> Administration Panel -> Roles** (`Read settings`, `Run AI actions`, `Manage settings`).

## Usage

- **Content Manager Edit View:** Open any collection or single type entry and use the **Nodecode Cyber AI** side panel to run Security & PII Audits, SEO Metadata generation, Summarization, Copy Tightening, or Custom Prompts on the live entry fields.
- **Workbench:** Open **Nodecode AI** from the left admin navigation bar to test prompts or audit arbitrary Markdown/code drafts.

## Telemetry & Privacy

This plugin collects **zero** telemetry, usage analytics, or Strapi secrets. Outbound HTTP requests go strictly to the `baseUrl` you configure. See the [Nodecode Privacy Policy](https://nodecode.ai/privacy) and [Zero Data Retention architecture](https://nodecode.ai/zero-data-retention) for API details.

## Links

- Homepage: [https://nodecode.ai/](https://nodecode.ai/)
- Cyber v1 Model Card: [https://nodecode.ai/cyber](https://nodecode.ai/cyber)
- Cyber v1 API Docs: [https://nodecode.ai/docs/cyber](https://nodecode.ai/docs/cyber)
- Nodecode CLI Install Docs: [https://nodecode.ai/docs/install](https://nodecode.ai/docs/install)
- Report Issues: [https://github.com/nodecode-ai/strapi-plugin-nodecode/issues](https://github.com/nodecode-ai/strapi-plugin-nodecode/issues)

## License

MIT - Copyright (c) 2026 Foresight Labs.
