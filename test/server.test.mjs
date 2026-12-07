import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

import serverPlugin, { extractDocumentText } from '../dist/server/index.mjs';
import { createRequire } from 'node:module';

test('plugin exports standard Strapi 5 server lifecycle hooks and built admin bundles exist', () => {
  assert.equal(typeof serverPlugin.bootstrap, 'function');
  assert.equal(typeof serverPlugin.config.validator, 'function');
  assert.equal(typeof serverPlugin.controllers.nodecode, 'function');
  assert.equal(typeof serverPlugin.services.settings, 'function');
  assert.equal(typeof serverPlugin.services.nodecode, 'function');

  const adminMjs = path.resolve(import.meta.dirname, '../dist/admin/index.mjs');
  const adminCjs = path.resolve(import.meta.dirname, '../dist/admin/index.js');
  const serverCjs = path.resolve(import.meta.dirname, '../dist/server/index.js');
  assert.ok(fs.existsSync(adminMjs), 'dist/admin/index.mjs must exist');
  assert.ok(fs.existsSync(adminCjs), 'dist/admin/index.js must exist');
  assert.ok(fs.existsSync(serverCjs), 'dist/server/index.js must exist');
});

test('all routes are strictly admin-only and RBAC-protected', () => {
  const routeGroups = Object.keys(serverPlugin.routes);
  assert.deepEqual(routeGroups, ['admin']);
  assert.equal(serverPlugin.routes.admin.type, 'admin');
  assert.equal(serverPlugin.routes.admin.routes.length, 4);

  for (const r of serverPlugin.routes.admin.routes) {
    assert.ok(Array.isArray(r.config?.policies), `route ${r.path} must declare policies`);
    assert.ok(
      r.config.policies.includes('admin::isAuthenticatedAdmin'),
      `route ${r.path} must require admin::isAuthenticatedAdmin`
    );
    const hasPerm = r.config.policies.some(
      (p) => typeof p === 'object' && p.name === 'admin::hasPermissions' && p.config?.actions?.length > 0
    );
    assert.ok(hasPerm, `route ${r.path} must require admin::hasPermissions`);
  }
});

test('config validator accepts HTTPS and localhost, rejects insecure/metadata URLs', () => {
  assert.doesNotThrow(() => serverPlugin.config.validator({ baseUrl: 'https://api.nodecode.ai/v1' }));
  assert.doesNotThrow(() => serverPlugin.config.validator({ baseUrl: 'http://localhost:11434/v1' }));
  assert.doesNotThrow(() => serverPlugin.config.validator({ baseUrl: 'http://127.0.0.1:8000/v1' }));

  assert.throws(() => serverPlugin.config.validator({ baseUrl: 'http://example.com/v1' }), /https:\/\//i);
  assert.throws(() => serverPlugin.config.validator({ baseUrl: 'http://169.254.169.254/latest/meta-data' }), /not allowed/i);
  assert.throws(() => serverPlugin.config.validator({ baseUrl: 'http://0.0.0.0:8000/v1' }), /not allowed/i);
  assert.throws(() => serverPlugin.config.validator({ baseUrl: 'file:///etc/passwd' }), /https:\/\//i);
  assert.throws(() => serverPlugin.config.validator({ baseUrl: 'https://user:pass@api.nodecode.ai/v1' }), /credentials/i);
  assert.throws(() => serverPlugin.config.validator({ reasoningEffort: 'extreme' }), /reasoningEffort/i);
  assert.throws(() => serverPlugin.config.validator({ timeoutMs: 500 }), /timeoutMs/i);
});

test('settings service never echoes raw API key and honors env > config > store precedence', async () => {
  const prevEnv = process.env.NODECODE_API_KEY;
  try {
    delete process.env.NODECODE_API_KEY;
    let stored = null;
    const fakeStrapi = {
      config: { get: () => ({ baseUrl: 'https://api.nodecode.ai/v1', apiKey: '' }) },
      store: () => ({
        get: async () => stored,
        set: async ({ value }) => {
          stored = value;
        },
      }),
    };

    const svc = serverPlugin.services.settings({ strapi: fakeStrapi });
    const updated = await svc.updateSettings({ apiKey: 'nc_super_secret_12345678', model: 'nodecode-cyber-v1' });
    assert.equal(updated.hasApiKey, true);
    assert.equal(updated.keySource, 'store');
    assert.equal(updated.apiKeyPreview, 'nc_s...5678');
    assert.equal('apiKey' in updated, false);
    assert.ok(!JSON.stringify(updated).includes('nc_super_secret_12345678'));

    // Env takes precedence over store
    process.env.NODECODE_API_KEY = 'nc_env_override_99998888';
    const withEnv = await svc.getPublicSettings();
    assert.equal(withEnv.keySource, 'env');
    assert.equal(withEnv.apiKeyPreview, 'nc_e...8888');

    // Clear stored key works
    delete process.env.NODECODE_API_KEY;
    const cleared = await svc.updateSettings({ clearApiKey: true });
    assert.equal(cleared.hasApiKey, false);
    assert.equal(cleared.keySource, 'none');
  } finally {
    if (prevEnv === undefined) delete process.env.NODECODE_API_KEY;
    else process.env.NODECODE_API_KEY = prevEnv;
  }
});

test('server service and controller handle testConnection, runAction, retries, prompt caching, reasoning, and redaction', async () => {
  let chatCalls = 0;
  let lastChatBody = null;
  let lastAuthHeader = null;

  const server = http.createServer((req, res) => {
    lastAuthHeader = req.headers.authorization || null;
    if (req.url === '/v1/models' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'nodecode-cyber-v1' }] }));
      return;
    }
    if (req.url === '/v1/chat/completions' && req.method === 'POST') {
      chatCalls += 1;
      let raw = '';
      req.on('data', (chunk) => { raw += chunk; });
      req.on('end', () => {
        lastChatBody = JSON.parse(raw);
        if (chatCalls === 1) {
          res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': '0' });
          res.end(JSON.stringify({ error: 'rate_limited' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
          model: 'nodecode-cyber-v1',
          choices: [{
            message: {
              role: 'assistant',
              reasoning: 'Checked for hardcoded tokens and XSS tags.',
              content: 'No security issues found.',
            },
          }],
          usage: {
            prompt_tokens: 120,
            completion_tokens: 12,
            total_tokens: 132,
            prompt_tokens_details: { cached_tokens: 80 },
          },
        }));
      });
      return;
    }
    res.writeHead(401, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'bad key Bearer nc_secret_should_not_leak' }));
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  const prevEnv = process.env.NODECODE_API_KEY;
  try {
    delete process.env.NODECODE_API_KEY;
    const stored = {
      baseUrl: `http://127.0.0.1:${port}/v1`,
      apiKey: 'nc_test_token_abcdef1234',
      model: 'nodecode-cyber-v1',
      reasoningEffort: 'medium',
      includeThinking: true,
      enablePromptCache: true,
      timeoutMs: 10000,
    };

    const settingsService = serverPlugin.services.settings({
      strapi: {
        config: { get: () => ({}) },
        store: () => ({ get: async () => stored, set: async () => {} }),
      },
    });
    const fakeStrapi = {
      plugin: () => ({
        service: (name) => (name === 'settings' ? settingsService : nodecodeService),
      }),
    };
    const nodecodeService = serverPlugin.services.nodecode({ strapi: fakeStrapi });
    const controller = serverPlugin.controllers.nodecode({ strapi: fakeStrapi });

    // Controller getSettings
    const getCtx = { body: null };
    await controller.getSettings(getCtx);
    assert.equal(getCtx.body.data.hasApiKey, true);
    assert.equal('apiKey' in getCtx.body.data, false);

    // Controller testConnection
    const testCtx = { body: null };
    await controller.testConnection(testCtx);
    assert.equal(testCtx.body.data.ok, true);
    assert.equal(testCtx.body.data.modelFound, true);
    assert.equal(lastAuthHeader, 'Bearer nc_test_token_abcdef1234');

    // Controller runAction (triggers retry on 429 then succeeds)
    const runCtx = {
      request: {
        body: {
          action: 'security_audit',
          content: 'Hello world blog post.',
          contentType: 'api::article.article',
        },
      },
      body: null,
      badRequest: (m) => { throw new Error(`unexpected badRequest: ${m}`); },
    };
    await controller.runAction(runCtx);
    assert.equal(chatCalls, 2);
    assert.equal(runCtx.body.data.content, 'No security issues found.');
    assert.equal(runCtx.body.data.reasoning, 'Checked for hardcoded tokens and XSS tags.');
    assert.equal(runCtx.body.data.usage.cachedTokens, 80);
    assert.equal(lastChatBody.prompt_cache_key, 'strapi:nodecode:api::article.article:security_audit');
    assert.equal(lastChatBody.reasoning_effort, 'medium');

    // Controller rejects invalid action cleanly
    let badMsg = null;
    await controller.runAction({
      request: { body: { action: 'drop_database', content: 'hi' } },
      badRequest: (m) => { badMsg = m; },
    });
    assert.match(badMsg, /Invalid action/);

    // Verify secret redaction on upstream 401
    stored.baseUrl = `http://127.0.0.1:${port}/broken`;
    const failConn = await nodecodeService.testConnection();
    assert.equal(failConn.ok, false);
    assert.ok(!failConn.error.includes('nc_secret_should_not_leak'));
    assert.ok(!failConn.error.includes('nc_test_token_abcdef1234'));
  } finally {
    if (prevEnv === undefined) delete process.env.NODECODE_API_KEY;
    else process.env.NODECODE_API_KEY = prevEnv;
    server.close();
  }
});

test('bootstrap registers RBAC actions cleanly', async () => {
  let registered = [];
  await serverPlugin.bootstrap({
    strapi: {
      admin: {
        services: {
          permission: {
            actionProvider: {
              registerMany: async (actions) => {
                registered = actions;
              },
            },
          },
        },
      },
    },
  });
  assert.deepEqual(
    registered.map((a) => a.uid),
    ['read', 'use', 'settings']
  );
  assert.ok(registered.every((a) => a.pluginName === 'nodecode'));
});

test('admin documentText helper extracts Strapi blocks, strings, and skips internal metadata', async () => {
  const req = createRequire(import.meta.url);
  const cjs = req('../dist/server/index.js');
  assert.equal(typeof cjs.extractDocumentText, 'function');
  const text = extractDocumentText({
    id: 42,
    documentId: 'doc_abc',
    createdAt: '2026-12-07T00:00:00Z',
    title: 'Zero Data Retention Guide',
    body: [
      { type: 'paragraph', children: [{ type: 'text', text: 'Never log prompts.' }] },
    ],
    seo: { metaTitle: 'ZDR Guide', metaDescription: 'Architectural ZDR.' },
  });
  assert.ok(text.includes('## title\nZero Data Retention Guide'));
  assert.ok(text.includes('Never log prompts.'));
  assert.ok(text.includes('metaTitle: ZDR Guide'));
  assert.ok(!text.includes('doc_abc'));
  assert.ok(!text.includes('createdAt'));
});
