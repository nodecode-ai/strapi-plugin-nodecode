import * as React from 'react';
import { useFetchClient } from '@strapi/strapi/admin';
import {
  Alert,
  Badge,
  Box,
  Button,
  Divider,
  Field,
  Flex,
  Loader,
  Main,
  SingleSelect,
  SingleSelectOption,
  Switch,
  Typography,
} from '@strapi/design-system';
import { Check, Play } from '@strapi/icons';
import { PLUGIN_ID } from '../pluginId';

interface PublicSettings {
  baseUrl: string;
  model: string;
  reasoningEffort: 'low' | 'medium' | 'high';
  includeThinking: boolean;
  enablePromptCache: boolean;
  timeoutMs: number;
  maxInputChars: number;
  hasApiKey: boolean;
  keySource: 'env' | 'config' | 'store' | 'none';
  apiKeyPreview: string;
}

interface TestResult {
  ok: boolean;
  baseUrl: string;
  model: string;
  modelFound: boolean;
  availableModels: string[];
  latencyMs: number;
  error?: string;
}

export const SettingsPage = () => {
  const { get, put, post } = useFetchClient();
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);

  const [settings, setSettings] = React.useState<PublicSettings | null>(null);
  const [baseUrl, setBaseUrl] = React.useState('https://api.nodecode.ai/v1');
  const [apiKey, setApiKey] = React.useState('');
  const [model, setModel] = React.useState('nodecode-cyber-v1');
  const [reasoningEffort, setReasoningEffort] = React.useState<'low' | 'medium' | 'high'>('low');
  const [includeThinking, setIncludeThinking] = React.useState(false);
  const [enablePromptCache, setEnablePromptCache] = React.useState(true);
  const [timeoutMs, setTimeoutMs] = React.useState('60000');

  const [notice, setNotice] = React.useState<{ variant: 'success' | 'danger'; title: string; body: string } | null>(null);

  const hydrate = (data: PublicSettings) => {
    setSettings(data);
    setBaseUrl(data.baseUrl);
    setModel(data.model);
    setReasoningEffort(data.reasoningEffort);
    setIncludeThinking(data.includeThinking);
    setEnablePromptCache(data.enablePromptCache);
    setTimeoutMs(String(data.timeoutMs));
    setApiKey('');
  };

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await get<{ data: PublicSettings }>(`/${PLUGIN_ID}/settings`);
        if (active && res.data?.data) {
          hydrate(res.data.data);
        }
      } catch (err: any) {
        if (active) {
          setNotice({
            variant: 'danger',
            title: 'Could not load settings',
            body: err?.response?.data?.error?.message || err?.message || 'Failed to read plugin settings.',
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [get]);

  const handleSave = async (clearApiKey = false) => {
    setSaving(true);
    setNotice(null);
    try {
      const payload: Record<string, unknown> = {
        baseUrl: baseUrl.trim(),
        model: model.trim(),
        reasoningEffort,
        includeThinking,
        enablePromptCache,
        timeoutMs: Number(timeoutMs),
      };
      if (clearApiKey) {
        payload.clearApiKey = true;
      } else if (apiKey.trim()) {
        payload.apiKey = apiKey.trim();
      }

      const res = await put<{ data: PublicSettings }>(`/${PLUGIN_ID}/settings`, payload);
      hydrate(res.data.data);
      setNotice({
        variant: 'success',
        title: 'Settings saved',
        body: clearApiKey ? 'Stored API key cleared.' : 'Nodecode Cyber AI settings updated.',
      });
    } catch (err: any) {
      setNotice({
        variant: 'danger',
        title: 'Save failed',
        body: err?.response?.data?.error?.message || err?.message || 'Invalid configuration.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setNotice(null);
    try {
      const res = await post<{ data: TestResult }>(`/${PLUGIN_ID}/test`, {});
      const r = res.data.data;
      if (r.ok) {
        setNotice({
          variant: 'success',
          title: `Connection verified (${r.latencyMs} ms)`,
          body: r.modelFound
            ? `Endpoint ${r.baseUrl} responded and model "${r.model}" is available.`
            : `Endpoint ${r.baseUrl} responded, but "${r.model}" was not listed in /models (${r.availableModels.slice(0, 5).join(', ')}).`,
        });
      } else {
        setNotice({
          variant: 'danger',
          title: 'Connection test failed',
          body: r.error || 'Could not reach the configured model endpoint.',
        });
      }
    } catch (err: any) {
      setNotice({
        variant: 'danger',
        title: 'Connection test failed',
        body: err?.response?.data?.error?.message || err?.message || 'Request failed.',
      });
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <Main>
        <Box padding={8}>
          <Loader>Loading Nodecode Cyber AI settings...</Loader>
        </Box>
      </Main>
    );
  }

  return (
    <Main>
      <Box padding={8} background="neutral100">
        <Flex direction="column" alignItems="stretch" gap={6} maxWidth="840px">
          <Flex justifyContent="space-between" alignItems="center" wrap="wrap" gap={3}>
            <Box>
              <Typography variant="alpha" tag="h1">
                Nodecode Cyber AI
              </Typography>
              <Box marginTop={1}>
                <Typography variant="epsilon" textColor="neutral600">
                  Configure Nodecode Cyber v1 (EU-based Zero Data Retention API) or any OpenAI-compatible endpoint.
                </Typography>
              </Box>
            </Box>
            <Flex gap={2}>
              <Button variant="secondary" startIcon={<Play />} loading={testing} onClick={handleTest}>
                Test connection
              </Button>
              <Button startIcon={<Check />} loading={saving} onClick={() => handleSave(false)}>
                Save
              </Button>
            </Flex>
          </Flex>

          {notice && (
            <Alert
              variant={notice.variant}
              title={notice.title}
              closeLabel="Close"
              onClose={() => setNotice(null)}
            >
              {notice.body}
            </Alert>
          )}

          <Box padding={6} background="neutral0" shadow="filterShadow" hasRadius>
            <Flex direction="column" alignItems="stretch" gap={5}>
              <Flex justifyContent="space-between" alignItems="center" wrap="wrap" gap={2}>
                <Typography variant="delta" tag="h2">
                  API Connection
                </Typography>
                {settings && (
                  <Badge active={settings.hasApiKey}>
                    {settings.hasApiKey
                      ? `Key active (${settings.keySource}: ${settings.apiKeyPreview})`
                      : 'No API key configured'}
                  </Badge>
                )}
              </Flex>

              <Field.Root
                name="baseUrl"
                hint="Default is https://api.nodecode.ai/v1. You can also point to a local Ollama/vLLM or any HTTPS OpenAI-compatible endpoint."
              >
                <Field.Label>Base URL</Field.Label>
                <Field.Input
                  value={baseUrl}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setBaseUrl(e.target.value)}
                  placeholder="https://api.nodecode.ai/v1"
                />
                <Field.Hint />
              </Field.Root>

              <Field.Root
                name="apiKey"
                hint="Recommended: set NODECODE_API_KEY in your server environment. Values entered here are stored write-only and never sent back to the browser."
              >
                <Field.Label>API Key (optional override)</Field.Label>
                <Field.Input
                  type="password"
                  value={apiKey}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setApiKey(e.target.value)}
                  placeholder={settings?.hasApiKey ? 'Leave blank to keep existing key' : 'nc_...'}
                />
                <Field.Hint />
              </Field.Root>

              {settings?.keySource === 'store' && (
                <Box>
                  <Button variant="danger-light" size="S" loading={saving} onClick={() => handleSave(true)}>
                    Clear stored API key
                  </Button>
                </Box>
              )}

              <Field.Root
                name="model"
                hint="Default model is nodecode-cyber-v1 (DeepSeek V4.1 Flash uncensored inference)."
              >
                <Field.Label>Model</Field.Label>
                <Field.Input
                  value={model}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setModel(e.target.value)}
                  placeholder="nodecode-cyber-v1"
                />
                <Field.Hint />
              </Field.Root>

              <Divider />

              <Typography variant="delta" tag="h2">
                Reasoning &amp; Performance
              </Typography>

              <Field.Root name="reasoningEffort" hint="Controls Cyber v1 reasoning depth per request.">
                <Field.Label>Reasoning effort</Field.Label>
                <SingleSelect
                  value={reasoningEffort}
                  onChange={(val: string | number) =>
                    setReasoningEffort(String(val) as 'low' | 'medium' | 'high')
                  }
                >
                  <SingleSelectOption value="low">Low (fastest)</SingleSelectOption>
                  <SingleSelectOption value="medium">Medium (balanced)</SingleSelectOption>
                  <SingleSelectOption value="high">High (deep security audit)</SingleSelectOption>
                </SingleSelect>
                <Field.Hint />
              </Field.Root>

              <Flex justifyContent="space-between" alignItems="center" gap={4}>
                <Box>
                  <Typography variant="omega" fontWeight="bold">
                    Include reasoning trace
                  </Typography>
                  <Typography variant="pi" textColor="neutral600" tag="p">
                    Display model reasoning steps alongside the final output.
                  </Typography>
                </Box>
                <Switch
                  aria-label="Include reasoning trace"
                  checked={includeThinking}
                  onCheckedChange={(checked: boolean) => setIncludeThinking(checked)}
                />
              </Flex>

              <Flex justifyContent="space-between" alignItems="center" gap={4}>
                <Box>
                  <Typography variant="omega" fontWeight="bold">
                    Prompt caching (prompt_cache_key)
                  </Typography>
                  <Typography variant="pi" textColor="neutral600" tag="p">
                    Sends a per-content-type cache key for lower latency and cached prompt rates on repeated runs.
                  </Typography>
                </Box>
                <Switch
                  aria-label="Enable prompt caching"
                  checked={enablePromptCache}
                  onCheckedChange={(checked: boolean) => setEnablePromptCache(checked)}
                />
              </Flex>

              <Field.Root name="timeoutMs" hint="Request timeout in milliseconds (5000 to 300000).">
                <Field.Label>Timeout (ms)</Field.Label>
                <Field.Input
                  type="number"
                  value={timeoutMs}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTimeoutMs(e.target.value)}
                />
                <Field.Hint />
              </Field.Root>
            </Flex>
          </Box>
        </Flex>
      </Box>
    </Main>
  );
};

export default SettingsPage;
