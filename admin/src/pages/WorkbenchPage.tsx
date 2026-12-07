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
  Main,
  SingleSelect,
  SingleSelectOption,
  Textarea,
  Typography,
} from '@strapi/design-system';
import { Check, Duplicate, Play } from '@strapi/icons';
import { PLUGIN_ID } from '../pluginId';

type ActionKind = 'security_audit' | 'seo_meta' | 'summarize' | 'rewrite' | 'custom';

interface RunResult {
  action: ActionKind;
  model: string;
  content: string;
  reasoning: string | null;
  usage: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    cachedTokens: number;
  };
  latencyMs: number;
}

export const WorkbenchPage = () => {
  const { post } = useFetchClient();
  const [action, setAction] = React.useState<ActionKind>('security_audit');
  const [content, setContent] = React.useState('');
  const [instruction, setInstruction] = React.useState('');
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<RunResult | null>(null);
  const [copied, setCopied] = React.useState(false);

  const handleRun = async () => {
    if (!content.trim()) {
      setError('Paste draft content, Markdown, or code to analyze.');
      return;
    }
    if (action === 'custom' && !instruction.trim()) {
      setError('Enter an instruction for the custom prompt.');
      return;
    }
    setRunning(true);
    setError(null);
    setCopied(false);

    try {
      const res = await post<{ data: RunResult }>(`/${PLUGIN_ID}/run`, {
        action,
        content,
        instruction: action === 'custom' ? instruction.trim() : undefined,
        contentType: 'workbench',
      });
      setResult(res.data.data);
    } catch (err: any) {
      setError(
        err?.response?.data?.error?.message ||
          err?.message ||
          'Request failed. Check Settings -> Nodecode Cyber AI.'
      );
    } finally {
      setRunning(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.content || typeof navigator === 'undefined' || !navigator.clipboard) return;
    await navigator.clipboard.writeText(result.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Main>
      <Box padding={8} background="neutral100">
        <Flex direction="column" alignItems="stretch" gap={6} maxWidth="920px">
          <Box>
            <Typography variant="alpha" tag="h1">
              Nodecode Cyber AI Workbench
            </Typography>
            <Box marginTop={1}>
              <Typography variant="epsilon" textColor="neutral600">
                Audit CMS drafts for leaked secrets/PII/XSS, generate SEO metadata, summarize, or rewrite copy with Zero Data Retention.
              </Typography>
            </Box>
          </Box>

          {error && (
            <Alert variant="danger" title="Error" closeLabel="Close" onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          <Box padding={6} background="neutral0" shadow="filterShadow" hasRadius>
            <Flex direction="column" alignItems="stretch" gap={4}>
              <Field.Root name="action">
                <Field.Label>Action</Field.Label>
                <SingleSelect
                  value={action}
                  onChange={(val: string | number) => setAction(String(val) as ActionKind)}
                >
                  <SingleSelectOption value="security_audit">Security &amp; PII Audit</SingleSelectOption>
                  <SingleSelectOption value="seo_meta">SEO Title &amp; Meta</SingleSelectOption>
                  <SingleSelectOption value="summarize">Summarize</SingleSelectOption>
                  <SingleSelectOption value="rewrite">Tighten &amp; Rewrite Copy</SingleSelectOption>
                  <SingleSelectOption value="custom">Custom Prompt</SingleSelectOption>
                </SingleSelect>
              </Field.Root>

              {action === 'custom' && (
                <Field.Root name="instruction">
                  <Field.Label>Instruction</Field.Label>
                  <Field.Input
                    value={instruction}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInstruction(e.target.value)}
                    placeholder="Translate to Dutch while keeping code blocks intact..."
                  />
                </Field.Root>
              )}

              <Field.Root name="content" hint="Never logged or retained when using Nodecode Cyber v1 ZDR.">
                <Field.Label>Draft content</Field.Label>
                <Textarea
                  placeholder="Paste Markdown, HTML, JSON, or article copy here..."
                  value={content}
                  onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setContent(e.target.value)}
                  style={{ minHeight: '180px' }}
                />
                <Field.Hint />
              </Field.Root>

              <Flex justifyContent="flex-end">
                <Button startIcon={<Play />} loading={running} onClick={handleRun}>
                  {running ? 'Running...' : 'Run action'}
                </Button>
              </Flex>
            </Flex>
          </Box>

          {result && (
            <Box padding={6} background="neutral0" shadow="filterShadow" hasRadius>
              <Flex direction="column" alignItems="stretch" gap={3}>
                <Flex justifyContent="space-between" alignItems="center" wrap="wrap" gap={2}>
                  <Flex gap={2} alignItems="center">
                    <Typography variant="delta" tag="h2">
                      Output
                    </Typography>
                    <Badge>{result.model}</Badge>
                  </Flex>
                  <Flex gap={2} alignItems="center">
                    <Typography variant="pi" textColor="neutral600">
                      {result.usage.promptTokens} in / {result.usage.completionTokens} out
                      {result.usage.cachedTokens > 0 ? ` (${result.usage.cachedTokens} cached)` : ''}
                      {' · '}
                      {result.latencyMs} ms
                    </Typography>
                    <Button
                      variant="tertiary"
                      size="S"
                      startIcon={copied ? <Check /> : <Duplicate />}
                      onClick={handleCopy}
                    >
                      {copied ? 'Copied' : 'Copy'}
                    </Button>
                  </Flex>
                </Flex>

                <Divider />

                <Box style={{ whiteSpace: 'pre-wrap' }}>
                  <Typography variant="omega">{result.content}</Typography>
                </Box>

                {result.reasoning && (
                  <Box padding={4} background="neutral100" hasRadius>
                    <Typography variant="sigma" textColor="neutral600">
                      Reasoning trace
                    </Typography>
                    <Box marginTop={2} style={{ whiteSpace: 'pre-wrap' }}>
                      <Typography variant="pi" textColor="neutral600">
                        {result.reasoning}
                      </Typography>
                    </Box>
                  </Box>
                )}
              </Flex>
            </Box>
          )}
        </Flex>
      </Box>
    </Main>
  );
};

export default WorkbenchPage;
