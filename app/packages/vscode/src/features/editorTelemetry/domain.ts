export type TrackingGates = {
  readonly settingEnabled: boolean;
  readonly hostTelemetryEnabled: boolean;
  readonly tokenPresent: boolean;
  readonly workspaceTrusted: boolean;
};

export function trackingAllowed(gates: TrackingGates): boolean {
  return (
    gates.settingEnabled &&
    gates.hostTelemetryEnabled &&
    gates.tokenPresent &&
    gates.workspaceTrusted
  );
}

const ALLOWED_PROPERTY_KEYS = new Set([
  'surface',
  'host',
  'extension_version',
  'listing_channel',
  'command',
  'scope',
  'outcome',
  'failure_class',
  'language_counts',
  'file_count_bucket',
  'duration_bucket',
  'forensics_enabled',
  'lookback_bucket',
  'map_source',
  'export_format',
  'consent',
  'feature',
]);

export type EditorEventName =
  | 'editor_activate'
  | 'editor_consent'
  | 'editor_command'
  | 'editor_generate'
  | 'editor_forensics'
  | 'editor_map_open'
  | 'editor_share'
  | 'editor_tracelens_open'
  | 'editor_export'
  | 'editor_open_app'
  | 'editor_error'
  | 'editor_parity_feature';

export type EditorEventProperties = Record<string, unknown>;

export type EditorEvent = {
  readonly name: EditorEventName | string;
  readonly properties: EditorEventProperties;
};

export function sanitizeEditorEvent(event: EditorEvent): EditorEvent {
  const properties: EditorEventProperties = {};
  for (const [key, value] of Object.entries(event.properties)) {
    if (!ALLOWED_PROPERTY_KEYS.has(key)) continue;
    if (value === undefined) continue;
    properties[key] = value;
  }
  return { name: event.name, properties };
}

export function fileCountBucket(count: number): '0' | '1-10' | '11-50' | '51-200' | '201+' {
  if (count <= 0) return '0';
  if (count <= 10) return '1-10';
  if (count <= 50) return '11-50';
  if (count <= 200) return '51-200';
  return '201+';
}

export function durationBucket(ms: number): '<1s' | '1-5s' | '5-15s' | '15-60s' | '60s+' {
  if (ms < 1000) return '<1s';
  if (ms < 5000) return '1-5s';
  if (ms < 15000) return '5-15s';
  if (ms < 60000) return '15-60s';
  return '60s+';
}

export function languageCounts(paths: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const file of paths) {
    const language = languageOf(file);
    if (!language) continue;
    counts[language] = (counts[language] ?? 0) + 1;
  }
  return counts;
}

function languageOf(file: string): string | undefined {
  const base = file.replaceAll('\\', '/').split('/').pop() ?? '';
  if (base === 'Pulumi.yaml' || base === 'Pulumi.yml' || isPulumiStackFile(base)) {
    return 'Pulumi';
  }
  if (base.endsWith('.tf') || base.endsWith('.tf.json')) return 'Terraform';
  if (base.endsWith('.ts') || base.endsWith('.tsx')) return 'TypeScript';
  if (
    base.endsWith('.js') ||
    base.endsWith('.jsx') ||
    base.endsWith('.mjs') ||
    base.endsWith('.cjs')
  ) {
    return 'JavaScript';
  }
  if (base.endsWith('.cs')) return 'C#';
  if (base.endsWith('.py')) return 'Python';
  if (base.endsWith('.go')) return 'Go';
  if (base.endsWith('.java')) return 'Java';
  return undefined;
}

function isPulumiStackFile(base: string): boolean {
  if (!base.startsWith('Pulumi.')) return false;
  return base.endsWith('.yaml') || base.endsWith('.yml');
}
