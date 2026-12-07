import * as React from 'react';
import { useFetchClient } from '@strapi/strapi/admin';
import {
  Alert,
  Badge,
  Box,
  Button,
  Divider,
  Flex,
  SingleSelect,
  SingleSelectOption,
  Textarea,
  Typography,
} from '@strapi/design-system';
import { Check, Duplicate, Play } from '@strapi/icons';
import { PLUGIN_ID } from '../pluginId';
import { extractDocumentText } from '../utils/documentText';

type ActionKind = 'security_audit' | 'seo_meta' | 'summarize' | 'rewrite' | 'custom';

interface RunResponse {
  data: {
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
  };
}

interface PanelProps {
  model?: string;
  documentId?: string;
  document?: Record<string, unknown> | null;
}

const NodecodePanelContent = ({ model, document }: PanelProps) => {
  const { post } = useFetchClient();
  const [action, setAction] = React.useState<ActionKind>('security_audit');
  const [instruction, setInstruction] = React.useState('');
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<RunResponse['data'] | null>(null);
  const [copied, setCopied] = React.useState(false);

  const handleRun = async () => {
    const text = extractDocumentText(document);
    if (!text) {
      setError('This entry has no text fields to analyze yet.');
      return;
    }
    if (action === 'custom' && !instruction.trim()) {
      setError('Enter a custom instruction first.');
      return;
    }

    setRunning(true);
    setError(null);
    setCopied(false);

    try {
      const response = await post<RunResponse>(`/${PLUGIN_ID}/run`, {
        action,
        content: text,
        contentType: model,
        instruction: action === 'custom' ? instruction.trim() : undefined,
      });
      setResult(response.data.data);
    } catch (err: any) {
      const msg =
        err?.response?.data?.error?.message ||
        err?.message ||
        'Request failed. Check Nodecode settings.';
      setError(String(msg));
    } finally {
      setRunning(false);
    }
  };

  const handleCopy = async () => {
    if (!result?.content || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }
    await navigator.clipboard.writeText(result.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Flex direction="column" alignItems="stretch" gap={3} width="100%">
      <Typography variant="pi" textColor="neutral600">
        Zero-data-retention analysis using Nodecode Cyber v1 or your configured OpenAI-compatible API.
      </Typography>

      <SingleSelect
        aria-label="Nodecode AI action"
        value={action}
        onChange={(val: string | number) => setAction(String(val) as ActionKind)}
        size="S"
      >
        <SingleSelectOption value="security_audit">Security &amp; PII Audit</SingleSelectOption>
        <SingleSelectOption value="seo_meta">SEO Title &amp; Meta</SingleSelectOption>
        <SingleSelectOption value="summarize">Summarize Entry</SingleSelectOption>
        <SingleSelectOption value="rewrite">Tighten Copy</SingleSelectOption>
        <SingleSelectOption value="custom">Custom Prompt</SingleSelectOption>
      </SingleSelect>

      {action === 'custom' && (
        <Textarea
          aria-label="Custom instruction"
          placeholder="Ask Cyber v1 to transform or review this entry..."
          value={instruction}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setInstruction(e.target.value)}
        />
      )}

      <Button
        variant="secondary"
        fullWidth
        startIcon={<Play />}
        loading={running}
        onClick={handleRun}
      >
        {running ? 'Running...' : 'Run on current entry'}
      </Button>

      {error && (
        <Alert variant="danger" title="Error" closeLabel="Close" onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {result && (
        <Box
          padding={3}
          background="neutral100"
          hasRadius
          borderColor="neutral200"
        >
          <Flex direction="column" alignItems="stretch" gap={2}>
            <Flex justifyContent="space-between" alignItems="center" wrap="wrap" gap={1}>
              <Badge>{result.model}</Badge>
              <Typography variant="pi" textColor="neutral600">
                {result.usage.totalTokens} tok
                {result.usage.cachedTokens > 0 ? ` (${result.usage.cachedTokens} cached)` : ''}
                {' · '}
                {result.latencyMs} ms
              </Typography>
            </Flex>

            <Divider />

            <Box style={{ maxHeight: '260px', overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
              <Typography variant="omega">{result.content}</Typography>
            </Box>

            {result.reasoning && (
              <Box padding={2} background="neutral0" hasRadius>
                <Typography variant="pi" fontWeight="bold" textColor="neutral600">
                  Reasoning trace
                </Typography>
                <Box marginTop={1} style={{ maxHeight: '140px', overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
                  <Typography variant="pi" textColor="neutral600">
                    {result.reasoning}
                  </Typography>
                </Box>
              </Box>
            )}

            <Button
              variant="tertiary"
              size="S"
              startIcon={copied ? <Check /> : <Duplicate />}
              onClick={handleCopy}
            >
              {copied ? 'Copied' : 'Copy output'}
            </Button>
          </Flex>
        </Box>
      )}
    </Flex>
  );
};

export const NodecodeEditViewPanel = (props: PanelProps) => {
  if (!props.document) {
    return null;
  }

  return {
    title: 'Nodecode Cyber AI',
    content: <NodecodePanelContent {...props} />,
  };
};

export default NodecodeEditViewPanel;
