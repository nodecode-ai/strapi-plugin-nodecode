const IGNORED_KEYS = new Set([
  'id',
  'documentId',
  'createdAt',
  'updatedAt',
  'publishedAt',
  'createdBy',
  'updatedBy',
  'locale',
  'localizations',
  'status',
  '__component',
]);

function flattenValue(value: unknown, depth = 0): string {
  if (value === null || value === undefined || depth > 6) {
    return '';
  }
  if (typeof value === 'string') {
    return value.trim();
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (Array.isArray(value)) {
    const parts = value.map((item) => flattenValue(item, depth + 1)).filter(Boolean);
    return parts.join('\n');
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    // Strapi 5 Blocks rich-text nodes have `text` and/or `children`
    if (typeof obj.text === 'string' && Object.keys(obj).length <= 6) {
      return obj.text;
    }
    if (Array.isArray(obj.children)) {
      return obj.children.map((child) => flattenValue(child, depth + 1)).filter(Boolean).join('');
    }
    const lines: string[] = [];
    for (const [k, v] of Object.entries(obj)) {
      if (IGNORED_KEYS.has(k) || k.startsWith('__')) continue;
      const flat = flattenValue(v, depth + 1);
      if (flat) {
        lines.push(`${k}: ${flat}`);
      }
    }
    return lines.join('\n');
  }
  return '';
}

export function extractDocumentText(
  document: Record<string, unknown> | null | undefined,
  maxChars = 24000
): string {
  if (!document || typeof document !== 'object') {
    return '';
  }
  const sections: string[] = [];
  for (const [key, value] of Object.entries(document)) {
    if (IGNORED_KEYS.has(key) || key.startsWith('__')) {
      continue;
    }
    const flat = flattenValue(value, 0).trim();
    if (flat) {
      sections.push(`## ${key}\n${flat}`);
    }
  }
  const combined = sections.join('\n\n').trim();
  if (combined.length <= maxChars) {
    return combined;
  }
  return `${combined.slice(0, maxChars)}\n\n[Truncated at ${maxChars} characters]`;
}
